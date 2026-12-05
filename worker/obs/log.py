"""The run log: what the worker says about itself, and what of it is kept.

Everything here writes to stdout always and to the database selectively, and
the second half of that sentence is new. Measured on 2026-12-05 the three
tables behind this module — `job_runs`, `job_stages`, `job_events` — held
206 MB of a 521 MB database against a 500 MB allowance, growing some 7 MB a
day. 3,184 runs a day, 2.49 stages and 2.07 events each, and the overwhelming
majority of them say that a two-minute tick found nothing to do.

Two rules now decide what reaches a table, and both keep stdout untouched:

  * **Only `warn` and `error` become rows.** `debug` and `info` are printed and
    nothing more. What an `info` event carried that anybody reads is the run's
    counters, and those are on `job_runs.counters` either way — the event was a
    second copy of them in prose. The cost of this is the admin's Events
    browser, which becomes a problems browser; the Problems panel it sits next
    to only ever read warn and error, and the recoverable flag it matches on
    rides events at those levels.

  * **A run that did nothing writes no rows at all.** The row is buffered until
    the run proves it did something, which is the first `count()`, the first
    warning, or a finish that is not `ok`. `stage.set()` deliberately does not
    count as proof: `parse` sets `pending` to 0 on every tick that had nothing
    to parse, which is the exact shape this is here to stop writing down.

The second rule is why `started_at` is passed explicitly rather than left to
the column default — a row written at the end of a run that the default
timestamped would claim to have started then.

What it costs, stated plainly: a run killed outright — OOM on a box whose swap
sits pinned at 415 MB — leaves no `running` row behind if it had not yet
counted anything, so the admin's "running for too long" check cannot see it.
Anything that reached its first unit of work is already in the table, and the
rollup ticks every two minutes and always counts something, so neither the
Jobs panel nor the host timeline goes quiet for long.
"""

from __future__ import annotations

import json
import socket
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any, Literal

import psycopg

from worker.obs import host

Level = Literal["debug", "info", "warn", "error"]
Row = dict[str, Any]

#: Levels that become a `job_events` row. The other two are printed and
#: forgotten; see the module docstring.
KEPT_LEVELS: frozenset[str] = frozenset({"warn", "error"})

#: Statuses that let a run go unrecorded when it counted nothing. A degraded
#: or failed run is always written, however little it did — that it did
#: nothing is then the most interesting thing about it.
QUIET_STATUSES: frozenset[str] = frozenset({"ok", "skipped_locked"})

_FORBIDDEN_CTX_KEYS = frozenset(
    {"chat_id", "phone", "phone_e164", "email", "address", "criteria", "token"}
)

# How bad each outcome is. ok is fine, degraded means something was lost,
# failed means it stopped. `skipped_locked` sits with ok: another run holds the
# lock, which is the lock doing its job.
SEVERITY = {"ok": 0, "skipped_locked": 0, "degraded": 1, "failed": 2}

class Run:

    def __init__(
        self,
        conn: psycopg.Connection[Row],
        *,
        job: str,
        trigger: str,
        run_url: str | None = None,
        dry_run: bool = False,
    ) -> None:
        self.conn = conn
        self.job = job

        self.trigger = trigger
        self.dry_run = dry_run
        # `float` rather than `int` since the host sample joined them: a load
        # average is the one counter here that is not a count. Ints go into a
        # float-valued dict without complaint, and `json.dumps` writes 2 as 2
        # either way, so nothing downstream reads differently.
        self.counters: dict[str, float] = {}
        # The worst thing any stage of this run reported.
        #
        # Without it a run was recorded as whatever the job function returned,
        # and a stage could degrade itself — a portal refusing us three times
        # running, a district left unread — while the run still said "ok" and
        # the dashboard showed a green tile and 0 failed. The stage knew; the
        # run did not ask. See `finish`.
        self.worst: str = "ok"
        self._stage_note: str | None = None
        # Whether that worst thing is the kind the next run undoes by itself.
        #
        # A portal refusing every exit address for one page is a lost read and
        # nothing more: the watermark does not move, so the next run reads back
        # over the gap and the only cost is latency. A channel with no
        # implementation behind it is not like that at all, and neither is a
        # district that could not be read back to its watermark — those stay
        # broken until somebody acts.
        #
        # Carried into the run's own events so the dashboard can tell the two
        # apart without matching on message text. See `problems` in
        # apps/web/lib/admin-queries.ts, which holds the recoverable kind back
        # until it has happened four runs in a row.
        self._recoverable: bool = False
        # Which machine this is. The portal readers run from the server and
        # from a desk both — Zoopla answers the server 403 and OpenRent 405 on
        # content pages — and without this the run log cannot say which of them
        # made a request.
        self._host = socket.gethostname()[:120] or None
        self._run_url = run_url
        # Kept rather than taken from the column default, because the row may
        # be written minutes after this moment. See the module docstring.
        self._started_at = datetime.now(UTC)
        #: The row's id once it exists. None means the run has not yet done
        #: anything worth a row.
        self._id: int | None = None
        #: Stages opened before the row existed, in the order they opened.
        #: Written in full — final status, counters and both timestamps — when
        #: the run materialises, or never.
        self._held_stages: list[Stage] = []
        # A dry run is always written down. It is asked for by a person, and
        # what it reports it reports through `stage.set` — the one channel that
        # deliberately does not count as having done work, because `parse`
        # sets `pending` to 0 on every idle tick. Without this line the one
        # kind of run whose entire purpose is to be read back would be the one
        # kind that leaves nothing behind.
        if dry_run:
            self._materialise()
        self.event(
            "info",
            f"run started: job={job} trigger={trigger} host={self._host}",
            dry_run=dry_run,
        )

    @property
    def id(self) -> int:
        """The row's id, writing the row first if it does not have one.

        A property rather than an attribute so that anything reaching for the
        id — now or in code written later — gets a real row rather than a
        surprise. Nothing inside this module reads it for that reason: the
        paths that must not force a write use `self._id` directly.
        """

        self._materialise()
        assert self._id is not None
        return self._id

    def _materialise(self) -> None:
        """Write the run row, and anything held back waiting for it.

        Idempotent and cheap to call: after the first time it is a None check.
        """

        if self._id is not None:
            return
        row = self.conn.execute(
            """
            INSERT INTO job_runs (job, trigger, run_url, host, started_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            """,
            (self.job, self.trigger, self._run_url, self._host, self._started_at),
        ).fetchone()
        assert row is not None
        self._id = int(row["id"])
        held, self._held_stages = self._held_stages, []
        for st in held:
            st._write()

    def event(
        self,
        level: Level,
        message: str,
        *,
        stage: str | None = None,
        source_key: str | None = None,
        **ctx: Any,
    ) -> None:
        leaked = _FORBIDDEN_CTX_KEYS & ctx.keys()
        if leaked:
            raise ValueError(f"personal data must not be logged: {sorted(leaked)}")
        record = {
            "ts": datetime.now(UTC).isoformat(),
            "level": level,
            # `_id`, never `id`: reading the property here would give every
            # run a row for the "run started" line and undo the whole point.
            # None drops out of the dict below, which is the honest answer —
            # a run with no row has no id to print.
            "run_id": self._id,
            "stage": stage,
            "source": source_key,
            "msg": message,
            **ctx,
        }
        print(json.dumps({k: v for k, v in record.items() if v is not None}), file=sys.stdout)
        # stdout always, the table only for the two levels anybody reads back.
        if level not in KEPT_LEVELS:
            return
        self._materialise()
        self.conn.execute(
            """
            INSERT INTO job_events (run_id, level, stage, source_key, message, ctx)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (self._id, level, stage, source_key, message, json.dumps(ctx)),
        )

    def count(self, name: str, delta: int = 1) -> None:
        # The first unit of work this run has done, which is the signal the
        # row waits for. A counter is only ever recorded by something that
        # happened; `Stage.set` is the one that describes an empty queue, and
        # it deliberately does not come through here.
        self._materialise()
        self.counters[name] = self.counters.get(name, 0) + delta

    @contextmanager
    def stage(self, name: str, *, source_key: str | None = None) -> Iterator[Stage]:
        st = Stage(self, name, source_key)
        if self._id is not None:
            st._write()
        else:
            # Held until the run earns its row. A stage that opens, finds an
            # empty queue and closes is the commonest thing this worker does.
            self._held_stages.append(st)
        try:
            yield st
        except Exception as exc:
            st.finish("failed")
            self._note(name, "failed")
            self.event("error", f"{name} failed: {exc}", stage=name, source_key=source_key)
            raise
        else:
            st.finish(st.status)
            self._note(name, st.status, recoverable=st.recoverable)

    def _recoverable_ctx(self) -> dict[str, bool]:
        """`{"recoverable": True}` when it is, and nothing when it is not.

        Absent rather than false so that every event already in the table
        reads the same as one written now: a panel that asks for the flag gets
        no answer from either, which is the honest answer for a run that
        finished before the flag existed.
        """

        return {"recoverable": True} if self._recoverable else {}

    def _note(self, stage: str, status: str, *, recoverable: bool = False) -> None:
        if SEVERITY.get(status, 0) > SEVERITY.get(self.worst, 0):
            self.worst = status
            self._stage_note = stage
            self._recoverable = recoverable

    def finish(self, status: str, error: str | None = None) -> None:
        # A run is no better than its worst stage. The job function returns
        # "ok" when it did not itself raise, which is not the same thing as
        # nothing having gone wrong: `stage.degrade()` is the normal way a
        # portal reports that it was refused, and that used to leave the run
        # green.
        if SEVERITY.get(self.worst, 0) > SEVERITY.get(status, 0):
            self.event(
                "warn",
                f"run reported {status} but its {self._stage_note} stage was "
                f"{self.worst}; recording {self.worst}",
                **self._recoverable_ctx(),
            )
            status = self.worst
            if error is None:
                error = f"{self._stage_note} stage was {self.worst}"

        # A tick that found nothing, and is therefore not written down at all.
        #
        # `counters` is empty exactly when no stage counted anything — the same
        # test the SUMMARY line below has always used to print "(nothing to
        # do)" — and it is read before the host sample is merged in, which
        # would otherwise make every run look busy. A run that warned has
        # already materialised through `event`, so reaching here with no row
        # means nothing was said either.
        if self._id is None and status in QUIET_STATUSES and not self.counters:
            print(
                f"SUMMARY {datetime.now(UTC).astimezone():%Y-%m-%d %H:%M:%S} "
                f"run=- job={self.job} trigger={self.trigger} status={status}"
                f" (nothing to do, not recorded)",
                flush=True,
            )
            return

        # What the box looked like, taken here rather than at the start: by
        # now the run has been through whatever it was going to do, so this is
        # the reading that says whether it had the room — a sample taken
        # before the work is a sample of the machine at rest. One per run and
        # never more, which is all the admin console's Host tab asks for. See
        # `worker.obs.host` for why this lives in the run log at all, and why
        # a field it could not read is absent rather than zero.
        #
        # The Host tab's resolution now follows the runs that did something
        # rather than every tick. `rollup` runs every two minutes and always
        # counts, so the timeline keeps its shape.
        self.counters.update(host.snapshot().counters())

        self._materialise()
        self.conn.execute(
            """
            UPDATE job_runs
               SET finished_at = now(), status = %s, counters = %s, error = %s
             WHERE id = %s
            """,
            (status, json.dumps(self.counters), error, self._id),
        )

        level: Level = (
            "info" if status in ("ok", "skipped_locked")
            else "warn" if status == "degraded"
            else "error"
        )
        # Merged rather than passed alongside: the counters are splatted, and a
        # counter that one day happens to be called `recoverable` would be a
        # duplicate keyword and a crash at the very end of a run.
        self.event(
            level,
            f"run finished: {status}",
            **{**self.counters, **self._recoverable_ctx()},
        )

        counts = " ".join(f"{name}={value}" for name, value in sorted(self.counters.items()))
        print(
            f"SUMMARY {datetime.now(UTC).astimezone():%Y-%m-%d %H:%M:%S} "
            f"run={self.id} job={self.job} trigger={self.trigger} status={status}"
            + (f" {counts}" if counts else " (nothing to do)"),
            flush=True,
        )

class Stage:
    def __init__(self, run: Run, name: str, source_key: str | None) -> None:
        self.run = run
        #: The row's id, or None while the run it belongs to has none. See
        #: `Run.stage` and `_write`.
        self.id: int | None = None
        self.name = name
        self.source_key = source_key
        self.status = "ok"
        self.counters: dict[str, Any] = {}
        # Both kept rather than left to `now()`, for the reason the run keeps
        # its own: a held stage is written after it has already finished.
        self._started_at = datetime.now(UTC)
        self._finished_at: datetime | None = None
        # True only while every degradation so far has been recoverable. See
        # `degrade` and `Run._recoverable`.
        self.recoverable = False

    def log(self, level: Level, message: str, **ctx: Any) -> None:
        self.run.event(level, message, stage=self.name, source_key=self.source_key, **ctx)

    def count(self, name: str, delta: int = 1) -> None:
        self.counters[name] = int(self.counters.get(name, 0)) + delta
        self.run.count(name, delta)

    def set(self, name: str, value: Any) -> None:
        self.counters[name] = value

    def degrade(self, reason: str, *, recoverable: bool = False) -> None:
        """Record that this stage lost something, and say whether that is final.

        `recoverable` means the next run of this job undoes it with no help:
        a portal that refused every exit address for one page leaves the
        watermark where it was, so the read is late rather than lost. Default
        False, which is right for everything that needs a person — a channel
        with no implementation, a chat that does not exist, a district that
        could not be read back as far as its watermark.

        A stage that degrades twice is only recoverable if both were. One
        fault that outlives the run is enough to make the whole stage worth
        looking at, and it must not be hidden by a recoverable one beside it.
        """

        self.recoverable = (
            recoverable
            if self.status != "degraded"
            else self.recoverable and recoverable
        )
        self.status = "degraded"
        self.log("warn", reason, **({"recoverable": True} if recoverable else {}))

    def finish(self, status: str) -> None:
        self.status = status
        self._finished_at = datetime.now(UTC)
        # Still held: there is no row to update, and when one is written it
        # will carry all of this at once. A stage that is never written is one
        # whose run did nothing.
        if self.id is None:
            return
        self.run.conn.execute(
            "UPDATE job_stages SET finished_at = %s, status = %s, counters = %s WHERE id = %s",
            (self._finished_at, status, json.dumps(self.counters), self.id),
        )

    def _write(self) -> None:
        """Insert the row, in whatever state the stage has reached.

        Called either as the stage opens — the ordinary case, where only the
        start is known — or later, from `Run._materialise`, for a stage that
        has already run its course. One statement covers both.

        A stage that has not finished is written as 'running', which is what
        the column default used to give it: `self.status` starts life as 'ok'
        and only means anything once `finish` has set it, and `portalRuns` in
        apps/web/lib/admin-queries.ts counts those statuses over a window — a
        scrape still in flight must not be counted there as a clean one.
        """

        row = self.run.conn.execute(
            """
            INSERT INTO job_stages
                   (run_id, stage, source_key, started_at, finished_at, status, counters)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                self.run._id,
                self.name,
                self.source_key,
                self._started_at,
                self._finished_at,
                self.status if self._finished_at is not None else "running",
                json.dumps(self.counters),
            ),
        ).fetchone()
        assert row is not None
        self.id = int(row["id"])
