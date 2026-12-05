from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from worker.env import load_env

try:
    import psycopg
    from psycopg.rows import dict_row
except ModuleNotFoundError:
    sys.exit("report: psycopg is not installed. Run `uv sync` first.")

# Imported after the guard above, not with `load_env`: this module reaches
# psycopg too, and importing it first turns a missing dependency back into a
# traceback instead of the sentence that explains it.
from worker.obs import Run

Row = dict[str, Any]

DELIVERY_BY_DAY = """
SELECT date_trunc('day', coalesce(n.sent_at, n.created_at))::date AS day,
       count(*) FILTER (WHERE n.status = 'sent')    AS sent,
       count(*) FILTER (WHERE n.status = 'queued')  AS waiting,
       count(*) FILTER (WHERE n.status = 'failed')  AS failed,
       count(*) FILTER (WHERE n.status = 'skipped' AND n.error = 'share')
                                                    AS withheld,
       count(DISTINCT n.user_id)                    AS people
  FROM notifications n
 WHERE coalesce(n.sent_at, n.created_at) >= now() - make_interval(days => %(days)s)
 GROUP BY 1 ORDER BY 1 DESC
"""

DELIVERY_BY_USER = """
SELECT u.id,
       u.plan,
       u.plan_until,
       coalesce(p.delivery_share, 100)              AS share,
       count(*) FILTER (WHERE n.status = 'sent')    AS sent,
       count(*) FILTER (WHERE n.status = 'skipped' AND n.error = 'share')
                                                    AS withheld,
       count(*) FILTER (WHERE n.status = 'failed')  AS failed,
       max(n.sent_at)                               AS last_sent,
       (SELECT count(*) FROM subscriptions s WHERE s.user_id = u.id AND s.active) AS filters
  FROM users u
  LEFT JOIN plans p ON p.key = u.plan
  LEFT JOIN notifications n
         ON n.user_id = u.id
        AND coalesce(n.sent_at, n.created_at) >= now() - make_interval(days => %(days)s)
 WHERE u.status = 'active'
 GROUP BY u.id, u.plan, u.plan_until, p.delivery_share
 ORDER BY sent DESC, u.id
"""

DELIVERY_BY_HOUR = """
SELECT extract(hour FROM n.sent_at)::int AS hour, count(*) AS sent
  FROM notifications n
 WHERE n.status = 'sent'
   AND n.sent_at >= now() - make_interval(days => %(days)s)
 GROUP BY 1 ORDER BY 1
"""

INGEST_BY_DAY = """
SELECT date_trunc('day', received_at)::date AS day,
       source_key,
       count(*)                                          AS messages,
       count(*) FILTER (WHERE status = 'parsed')          AS parsed,
       count(*) FILTER (WHERE status = 'unparseable')     AS unparseable,
       -- The feed bot's own messages, told apart from a parse failure. One a
       -- day is the trial notice and is expected; a jump here means the bot
       -- has started saying something new.
       count(*) FILTER (WHERE status = 'ignored')         AS ignored,
       count(*) FILTER (WHERE status = 'new')             AS waiting
  FROM source_messages
 WHERE received_at >= now() - make_interval(days => %(days)s)
 GROUP BY 1, 2 ORDER BY 1 DESC, 2
"""

UNPARSEABLE_BY_REASON = """
SELECT coalesce(nullif(split_part(parse_error, ';', 1), ''), '(no reason recorded)')
                                       AS reason,
       count(*)                        AS messages,
       min(received_at)                AS oldest,
       max(received_at)                AS newest
  FROM source_messages
 WHERE status = 'unparseable'
 GROUP BY 1 ORDER BY 2 DESC LIMIT 12
"""

LISTINGS_BY_SOURCE = """
SELECT source_key,
       count(*)                                        AS total,
       count(*) FILTER (WHERE status = 'active')       AS active,
       max(first_seen_at)                              AS newest
  FROM listings GROUP BY 1 ORDER BY 1
"""

def table(title: str, rows: list[Row]) -> str:

    if not rows:
        return f"{title}\n  (nothing)\n"
    headers = list(rows[0].keys())
    widths = {
        h: max(len(h), *(len(fmt(r[h])) for r in rows)) for h in headers
    }
    line = "  ".join(h.ljust(widths[h]) for h in headers)
    rule = "  ".join("-" * widths[h] for h in headers)
    body = "\n".join(
        "  ".join(fmt(r[h]).ljust(widths[h]) for h in headers) for r in rows
    )
    return f"{title}\n{line}\n{rule}\n{body}\n"

def fmt(value: Any) -> str:
    if value is None:
        return "-"
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M")
    return str(value)

QUIET_FROM = 22
QUIET_UNTIL = 9
LONDON = ZoneInfo("Europe/London")

def awake_hours(since: datetime, until: datetime) -> float:

    start = since.astimezone(LONDON)
    end = until.astimezone(LONDON)
    if end <= start:
        return 0.0

    awake = 0.0
    step = start
    while step < end:
        boundary = min(step + timedelta(hours=1), end)
        hour = step.hour
        asleep = hour >= QUIET_FROM or hour < QUIET_UNTIL
        if not asleep:
            awake += (boundary - step).total_seconds() / 3600
        step = boundary
    return awake

def problems(conn: Any, *, quiet_hours: int, stale_hours: int) -> list[str]:

    found: list[str] = []

    def scalar(sql: str, params: tuple[Any, ...] = ()) -> Any:
        row = conn.execute(sql, params).fetchone()
        return None if row is None else next(iter(row.values()))

    latest = scalar("SELECT max(received_at) FROM source_messages")
    if latest is None:
        found.append("no source messages have ever been stored — the reader has not run")
    else:
        # Measured in hours when a listing would be expected, not wall clock.
        # Nobody posts a flat at 03:00, so counting the night makes the alert fire
        # every morning about a silence that means nothing.
        age = awake_hours(latest, datetime.now(timezone.utc))
        if age > quiet_hours:
            found.append(
                f"no new source message in {age:.1f}h of posting hours "
                f"(last {latest:%Y-%m-%d %H:%M}) — reader stopped, or the feed went quiet"
            )

    stuck = scalar(
        "SELECT count(*) FROM source_messages WHERE status = 'new' "
        "AND stored_at < now() - make_interval(hours => %s)",
        (stale_hours,),
    )
    if stuck:
        found.append(f"{stuck} source message(s) unparsed for over {stale_hours}h — parse job stopped")

    recent_bad = scalar(
        "SELECT count(*) FROM source_messages WHERE status = 'unparseable' "
        "AND received_at > now() - interval '24 hours'"
    )
    recent_all = scalar(
        "SELECT count(*) FROM source_messages WHERE received_at > now() - interval '24 hours'"
    ) or 0
    if recent_all >= 10 and recent_bad and recent_bad / recent_all > 0.2:
        found.append(
            f"{recent_bad} of {recent_all} messages in the last 24h could not be parsed "
            "— the source has probably changed its format"
        )

    # Only what nothing is holding back. A WhatsApp message whose 24-hour
    # window is shut sits queued for up to two days by design, and counting
    # those reported "delivery is not draining" every hour of every day — see
    # `queued_notifications` and 0055.
    waiting = scalar(
        "SELECT count(*) FROM queued_notifications WHERE held IS NULL "
        "AND created_at < now() - make_interval(hours => %s)",
        (stale_hours,),
    )
    if waiting:
        found.append(f"{waiting} message(s) queued for over {stale_hours}h — delivery is not draining")

    held = scalar(
        "SELECT count(*) FROM queued_notifications WHERE held IS NOT NULL "
        "AND created_at < now() - make_interval(days => 2)",
    )
    if held:
        found.append(
            f"{held} message(s) held for over two days — the backlog trim has stopped "
            "running, because nothing should survive it that long"
        )

    for row in conn.execute(
        "SELECT key, health, health_note FROM sources WHERE enabled AND health <> 'ok'"
    ).fetchall():
        found.append(f"source {row['key']} is {row['health']}: {row['health_note'] or 'no note'}")

    reachable = scalar(
        """
        SELECT count(*) FROM subscriptions s
          JOIN users u          ON u.id = s.user_id AND u.status = 'active'
          JOIN user_channels uc ON uc.user_id = u.id AND uc.is_primary
         WHERE s.active
        """
    )
    if not reachable:
        found.append("no active subscription has a delivery channel — nothing can be sent")

    return found

def tell_ops(message: str) -> bool:
    """Send one line to the ops chat. False when it could not be sent.

    Returns the outcome rather than swallowing it so the run can record
    whether the alert actually went — an alert that was never delivered and
    one that was look identical in the journal otherwise.
    """

    token = os.environ.get("TELEGRAM_OPS_TOKEN") or os.environ.get("TELEGRAM_TOKEN")
    chat = os.environ.get("TELEGRAM_OPS_CHAT")
    if not token or not chat:
        print(
            "report: no alert sent. Set TELEGRAM_OPS_CHAT, and either "
            "TELEGRAM_OPS_TOKEN for a separate alerting bot or TELEGRAM_TOKEN "
            "to reuse the one that serves users.",
            file=sys.stderr,
        )
        return False
    request = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=json.dumps({
            "chat_id": chat, "text": message, "disable_web_page_preview": True,
        }).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            if response.status >= 300:
                print(f"report: alert rejected with {response.status}", file=sys.stderr)
                return False
    except (urllib.error.URLError, OSError) as error:
        print(f"report: could not alert — {type(error).__name__}: {error}", file=sys.stderr)
        return False
    return True

def main() -> int:
    parser = argparse.ArgumentParser(description="Delivery statistics, and a check for silences.")
    parser.add_argument("--days", type=int, default=7, help="window for the report (default 7)")
    parser.add_argument("--out", default="reports", metavar="DIR",
                        help="where to write the report (default ./reports)")
    parser.add_argument("--no-alert", action="store_true",
                        help="write the report but send nothing to the ops chat")
    parser.add_argument("--fail-on-problems", action="store_true",
                        help="exit 1 when the report finds a problem. Off by default: "
                             "under systemd a non-zero exit means the report itself "
                             "failed, and OnFailure= cannot tell the two apart")
    parser.add_argument("--quiet-hours", type=int, default=6, metavar="H",
                        help="hours without a source message before that is a fault (default 6)")
    parser.add_argument("--stale-hours", type=int, default=2, metavar="H",
                        help="hours a message may sit unparsed or unsent (default 2)")
    parser.add_argument(
        "--trigger", default="manual", choices=("schedule", "manual", "retry"),
        help="recorded on the run for auditing, as for `python -m worker`")
    args = parser.parse_args()

    load_env()
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        print("report: DATABASE_URL is not set", file=sys.stderr)
        return 1

    stamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    directory = pathlib.Path(args.out)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"report-{stamp}.txt"

    # autocommit, as every worker job connects: the run row has to be visible
    # while the run is still going. Inside a transaction it would appear only
    # at the end, and a report killed halfway would roll its own row away —
    # leaving the dashboard unable to tell "it died" from "it never started".
    with psycopg.connect(url, autocommit=True, row_factory=dict_row) as conn:
        # This is why the job exists in `job_runs` at all: the admin dashboard
        # expects a `report` row and painted the tile "silent" for ever without
        # one, because the hourly check ran outside `python -m worker` and so
        # recorded nothing. A check nobody can see has stopped is not a check.
        #
        # No advisory lock, unlike the worker's jobs. This one only reads, and
        # two hourly reports overlapping costs a duplicate file and nothing
        # else — a lock would add a second connection to guard nothing.
        run = Run(conn, job="report", trigger=args.trigger)
        try:
            with run.stage("check") as stage:
                sections = [
                    f"Report {datetime.now():%Y-%m-%d %H:%M} · window {args.days} day(s)\n",
                    table("DELIVERY BY DAY",
                          conn.execute(DELIVERY_BY_DAY, {"days": args.days}).fetchall()),
                    table("PER SUBSCRIBER",
                          conn.execute(DELIVERY_BY_USER, {"days": args.days}).fetchall()),
                    table("BY HOUR OF DAY",
                          conn.execute(DELIVERY_BY_HOUR, {"days": args.days}).fetchall()),
                    table("INGEST", conn.execute(INGEST_BY_DAY, {"days": args.days}).fetchall()),
                    table("WHY MESSAGES DID NOT PARSE",
                          conn.execute(UNPARSEABLE_BY_REASON).fetchall()),
                    table("LISTINGS", conn.execute(LISTINGS_BY_SOURCE).fetchall()),
                ]
                faults = problems(
                    conn, quiet_hours=args.quiet_hours, stale_hours=args.stale_hours
                )
                stage.set("problems", len(faults))

                if faults:
                    sections.append(
                        "PROBLEMS\n" + "\n".join(f"  ! {f}" for f in faults) + "\n"
                    )
                else:
                    sections.append("PROBLEMS\n  none\n")

                report = "\n".join(sections)
                path.write_text(report, encoding="utf-8")
                print(report)
                print(f"report: written to {path}")

                # One warning per fault, and the run still finishes "ok".
                #
                # The status of this run answers "did the hourly check run",
                # which is the only question its own tile can answer: the
                # faults belong to the jobs that caused them and are already
                # red on their own tiles. Recording them as the report's own
                # degradation would paint two tiles for one fault and leave
                # the report amber for something it found rather than
                # something it did.
                #
                # As events, though, they put this run behind the run log's
                # "only with problems" filter and give its line something to
                # quote — which is where you would look for them.
                for fault in faults:
                    stage.log("warn", fault)

                if faults and not args.no_alert:
                    told = tell_ops(
                        "⚠️ Something is stuck:\n\n" + "\n".join(f"• {f}" for f in faults)
                    )
                    stage.count("alerted" if told else "alert_failed")
        except Exception as exc:
            run.finish("failed", error=f"{type(exc).__name__}: {exc}")
            raise
        run.finish("ok")

    return 1 if faults and args.fail_on_problems else 0

if __name__ == "__main__":
    raise SystemExit(main())
