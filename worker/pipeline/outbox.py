from __future__ import annotations

import hashlib
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

import psycopg

from worker import store
from worker.contracts.notify import (
    Action,
    Alert,
    AlertKind,
    ListingView,
    Recipient,
    SendResult,
)
from worker.notify import build_notifier
from worker.notify.ops import tell_ops
from worker.notify.plans import (
    GIFT_BUTTON,
    GIFT_TAP,
    checkin_notice,
    checkout_link,
    digest_notice,
    gift_offer,
    notice_for,
)
from worker.notify.whatsapp import window_open
from worker.obs import Run
from worker.pipeline.match import DUPLICATE, is_eligible, matches

Row = dict[str, Any]
Conn = psycopg.Connection[Row]

MAX_ATTEMPTS = 5

BATCH = 250

# The digest is a summary of the day, so it goes out when the day is over rather
# than whenever the first drain after midnight happens to run. London time, not
# the database's UTC: it is addressed to a person in London.
DIGEST_HOUR = 20
DIGEST_ZONE = ZoneInfo("Europe/London")

ALERT_KINDS: dict[str, AlertKind] = {
    "new_listing": "listing",
    "price_drop": "listing",
    "welcome": "welcome",
    "stopped": "stopped",
}

def in_share(user_id: int, listing_id: int, share: int) -> bool:

    if share >= 100:
        return True
    if share <= 0:
        return False
    digest = hashlib.sha256(f"{user_id}:{listing_id}".encode()).digest()

    return (int.from_bytes(digest[:2], "big") % 100) < share

def queue_matches(conn: Conn, run: Run, *, source_key: str, listing_ids: list[int]) -> None:

    with run.stage("match", source_key=source_key) as stage:
        stage.set("candidates", len(listing_ids))
        if not listing_ids:
            return

        # A source can be read and stored without being sent — see 0060. The
        # gate is here rather than at each call site because both of them, the
        # feed's ingest and a portal's sweep, arrive through this function, and
        # a rule about what a subscriber receives that is written down twice is
        # a rule that will one day be two rules.
        #
        # Said as a stage counter and not only as a log line: a muted source
        # looks exactly like a broken matcher from outside — candidates in,
        # nothing queued — and this is the difference.
        if not store.announces(conn, source_key):
            stage.set("muted", True)
            stage.log(
                "info",
                f"{source_key} is stored but not announced "
                f"(sources.announces is false); {len(listing_ids)} listing(s) "
                f"queued for nobody",
            )
            return

        subscriptions = store.active_subscriptions(conn)
        stage.set("subscriptions", len(subscriptions))
        if not subscriptions:
            stage.log("info", "no active subscriptions; nothing to queue")
            return

        listings = store.listings_for_matching(conn, listing_ids)
        pending: list[dict[str, Any]] = []

        for subscription in subscriptions:
            user_id = int(subscription["user_id"])
            criteria = subscription["criteria"] or {}

            for listing in listings:
                verdict = matches(criteria, listing)
                if not verdict:
                    # Counted under its own name: a flat muted because the other
                    # portal's copy of it was already sent is the dedupe rule
                    # working, not a filter that missed. It used to be invisible
                    # here — those rows never reached the matcher at all, they
                    # were dropped by `listings_for_matching` — and now that a
                    # subscription can ask for them, how often it fires is worth
                    # being able to read.
                    # Not "duplicate": the scrape stage already has a counter
                    # of that name for the rows it marks, and the two answer
                    # different questions — how many copies arrived, against
                    # how many were withheld from this subscriber.
                    stage.count(
                        "withheld_as_duplicate" if verdict is DUPLICATE else "not_matched"
                    )
                    continue

                eligible = is_eligible(listing, backfill_from=subscription["backfill_from"])
                if not eligible:
                    stage.count("not_eligible")
                    continue

                # `or 100` here read a nought share as "nothing was set, so
                # send everything" — and nought is exactly what a lapsed plan
                # falls back to on WhatsApp, where every message is billed. So
                # the people 0058 says must receive nothing were the one group
                # receiving all of it, each alert carrying a notice telling them
                # their access was limited to 0% of listings.
                raw = subscription.get("delivery_share")
                share = 100 if raw is None else int(raw)
                withheld = not in_share(user_id, int(listing["id"]), share)

                pending.append({
                    "user_id": user_id,
                    "subscription_id": int(subscription["id"]),
                    "listing_id": int(listing["id"]),
                    "channel": str(subscription["channel"]),
                    "kind": "new_listing",

                    "status": "skipped" if withheld else "queued",
                    "error": "share" if withheld else None,
                })

        written = store.queue_notifications(conn, pending)
        for row in pending:
            key = (row["user_id"], row["listing_id"])
            if key not in written:

                stage.count("already_notified")
            elif row["status"] == "skipped":
                stage.count("withheld_by_share")
            else:
                stage.count("queued")

SEED_COUNT = 5
SEED_DAYS = 3

SEED_POOL = 400

# Channels that do not get a starter batch.
#
# WhatsApp bills per message, so five listings at sign-up is five paid messages
# sent before the person has decided whether they want the service at all.
# Telegram costs nothing and keeps it.
#
# The batch exists because signing up and hearing nothing looks broken — but on
# WhatsApp the criteria card arrives immediately either way, so the first
# experience is not silence.
SEED_SKIPS = frozenset({"whatsapp"})


# The fields `criteria_line` writes by hand rather than through
# `_FILTER_VALUES`, named here so the "also …" fallback does not print them a
# second time.
#
# The first three lead the line. They decide whether a filter will ever match
# anything, so they are written first and in this order every time — a line
# read twenty at a time is only scannable if the fields keep their places.
# `send_duplicates` is by hand for the opposite reason: it is written last and
# in both directions, which the value renderers cannot do.
_FILTER_SHOWN = ("areas", "price_pcm", "bedrooms", "send_duplicates")

# "part" on its own reads as half a word rather than as a furnishing.
_FURNISHING = {"part": "part furnished"}

def _band(value: Any, suffix: str = "") -> str | None:
    """A min/max pair as one phrase, or None when neither bound is given."""

    if not isinstance(value, dict):
        return None
    low, high = value.get("min"), value.get("max")
    if low is None and high is None:
        return None
    if low is not None and high is not None:
        body = str(low) if low == high else f"{low}-{high}"
    elif high is not None:
        body = f"up to {high}"
    else:
        body = f"{low}+"
    return body + suffix

def _listed(value: Any, names: dict[str, str] | None = None) -> str | None:
    """A chosen-from-a-list filter as its values, not as its column name."""

    if not isinstance(value, list) or not value:
        return None
    return ", ".join((names or {}).get(str(one), str(one)) for one in value)

def _dates(value: Any) -> str | None:
    if not isinstance(value, dict):
        return None
    after, before = value.get("after"), value.get("before")
    if after and before:
        return f"{after} to {before}"
    if after:
        return f"from {after}"
    return f"to {before}" if before else None


# Everything a filter can hold beyond the three above, rendered as what was
# chosen rather than as the name of the field it was chosen into.
#
# This used to be `", ".join(sorted(rest))`, which put "also property_types,
# furnished" in the chat — the one thing a reader cannot act on. Knowing that a
# filter names a property type says nothing; knowing it wants a room says
# whether the search will match. The values are the news, and they were already
# in the row.
#
# A dict, so the order is fixed and matches the form rather than being
# whatever `sorted` makes of the keys. Anything not named here still appears as
# its bare key — a filter field added later is worth seeing badly rather than
# not at all, and the bare name is the signal to come and add it here.
_FILTER_VALUES: dict[str, Callable[[Any], str | None]] = {
    "property_types": _listed,
    "bathrooms": lambda value: _band(value, suffix=" bath"),
    "floor_area_sqft": lambda value: _band(value, suffix=" ft\u00b2"),
    "furnished": lambda value: _listed(value, _FURNISHING),
    "available_from": _dates,
    "pets_allowed": lambda value: "pets allowed" if value else None,
}

def criteria_line(criteria: dict[str, Any]) -> str:
    """One filter on one line. The subscriber's own card is the long version."""

    parts: list[str] = []

    areas = (criteria.get("areas") or {}).get("postcode_districts") or []
    if areas:
        shown = ", ".join(str(one) for one in areas[:6])
        parts.append(shown + (f" +{len(areas) - 6}" if len(areas) > 6 else ""))

    price = criteria.get("price_pcm") or {}
    low, high = price.get("min"), price.get("max")
    if high:
        parts.append(f"£{low or 0}-{high}")
    elif low:
        parts.append(f"£{low}+")

    beds = criteria.get("bedrooms") or {}
    few, many = beds.get("min"), beds.get("max")
    if few is not None and many is not None:
        parts.append(f"{few}-{many} bed" if few != many else f"{few} bed")
    elif few is not None:
        parts.append(f"{few}+ bed")
    elif many is not None:
        parts.append(f"up to {many} bed")

    # Everything else, as its values. A filter nobody can see is how a search
    # that matches nothing stays mysterious.
    for key, render in _FILTER_VALUES.items():
        # The overlap guard, and the only reason it is here: the three above
        # are written by hand, so naming one of them below as well would print
        # it twice rather than fail.
        if key in _FILTER_SHOWN or not criteria.get(key):
            continue
        said = render(criteria[key])
        if said:
            parts.append(said)

    # Whatever this file has not been taught to render. Sorted, because there
    # is no meaningful order for a field nobody has named yet, and prefixed so
    # that a key standing in for its value is visibly the odd one out.
    rest = sorted(
        k
        for k in criteria
        if k not in _FILTER_SHOWN and k not in _FILTER_VALUES and criteria[k]
    )
    if rest:
        parts.append("also " + ", ".join(rest))

    # Last, and said in both directions — the only filter here that is printed
    # when it is off as well as when it is on.
    #
    # It is not rendered with the rest because the rest are skipped when unset,
    # and unset is this one's commonest answer: the suppressing default. In the
    # ops chat that silence was the whole problem. Two messages about one flat
    # is the thing that gets reported, and a notice that says nothing cannot
    # tell "the subscriber asked for both portals' links" from "we have a bug" —
    # the state is only three words, and it is the three words this line is
    # read for.
    said = "duplicates sent" if criteria.get("send_duplicates") else "duplicates hidden"

    # The empty filter keeps its own sentence rather than being reduced to the
    # duplicates state: "matches everything" is the louder fact of the two, and
    # a notice reading only "duplicates hidden" would hide it.
    body = " · ".join(parts) if parts else "no filter set — matches everything"
    return f"{body} · {said}"

def arrival_line(row: Row) -> str:
    """Where this account came from, or "" when nothing is known — 0073.

    Empty rather than "unknown from unknown": an account opened before the
    columns existed has none of these, and a line of placeholders is worse than
    no line. The caller drops it.

    The city stays coarse on purpose. A city is the grain the dashboard uses
    and the grain the edge is honest at; a coordinate would be surveillance,
    and this goes to a chat.
    """

    parts: list[str] = []

    # First, because it is the question: which post is producing customers.
    source = row.get("arrived_source")
    if source:
        parts.append(f"from {source}")
    campaign = row.get("arrived_campaign")
    if campaign:
        parts.append(f"campaign {campaign}")

    # City and region as one phrase — "London, ENG" is one fact about where
    # somebody is, and two fields apart it reads as two.
    place = ", ".join(
        str(one) for one in (row.get("arrived_city"), row.get("arrived_region")) if one
    )
    if place:
        parts.append(place)

    language = row.get("arrived_language")
    if language:
        parts.append(str(language))

    return " · ".join(parts)

def signup_notice(row: Row) -> str:
    """The ops line for a filter that has just appeared.

    Says which account, where it came from and what it is looking for, and
    never how to reach them: this goes to a chat, and a chat is not where a
    phone number belongs.
    """

    # `.get` throughout: this line is commentary, and a column that is not
    # there must never be the reason a new subscriber misses their first batch.
    plan = str(row.get("plan") or "unknown plan")
    until = row.get("plan_until")
    when = f" until {until.strftime('%d %b')}" if until is not None else ""
    # The form writes a new subscription row every time, so this is the only
    # thing separating a new customer from somebody editing their search.
    first = int(row.get("filters") or 1) <= 1

    lines = [
        f"{'🎉 New subscriber' if first else '✏️ Filter replaced'} "
        f"#{int(row['user_id'])} on {row['channel']} · {plan}{when}",
        # Dropped when it is empty, which is why this is filtered rather than
        # joined straight through: a blank middle line reads as a bug.
        arrival_line(row),
        criteria_line(row["criteria"] or {}),
    ]
    return "\n".join(line for line in lines if line)

def seed_new_subscriptions(conn: Conn, run: Run, *, dry_run: bool = False) -> None:

    with run.stage("seed") as stage:
        owed = store.unseeded_subscriptions(conn)
        stage.set("subscriptions", len(owed))
        if not owed:
            return
        if dry_run:
            stage.set("suppressed", True)
            return

        pool = store.recent_listings(conn, days=SEED_DAYS, limit=SEED_POOL)
        stage.set("pool", len(pool))

        rows: list[dict[str, Any]] = []
        for subscription in owed:
            # Said before the branch below, not after it: WhatsApp gets no
            # starter batch, and sending the line from inside the batch would
            # have made WhatsApp the one sign-up nobody heard about. A failed
            # alert is counted and nothing more — the run is the thing that
            # matters, and this is the commentary.
            stage.count(
                "announced" if tell_ops(signup_notice(subscription)) else "announce_failed"
            )

            if str(subscription["channel"]) in SEED_SKIPS:
                # Marked as settled rather than left alone: an unseeded row is
                # reconsidered on every run, and this answer will not change.
                store.mark_seeded(conn, int(subscription["id"]))
                stage.count("skipped_costly_channel")
                continue

            criteria = subscription["criteria"] or {}
            chosen = 0
            for listing in pool:
                if chosen >= SEED_COUNT:
                    break
                if not matches(criteria, listing):
                    continue
                rows.append({
                    "user_id": int(subscription["user_id"]),
                    "subscription_id": int(subscription["id"]),
                    "listing_id": int(listing["id"]),
                    "channel": str(subscription["channel"]),
                    "kind": "new_listing",
                    "status": "queued",
                    "error": None,
                })
                chosen += 1

            store.mark_seeded(conn, int(subscription["id"]))
            stage.count("seeded")
            stage.count("offered", chosen)

        written = store.queue_notifications(conn, rows)
        stage.set("queued", len(written))

@dataclass(frozen=True)
class Outcome:

    status: str
    error: str | None = None
    stop_user: bool = False
    provider_msg_id: str | None = None
    cost_micros: int = 0
    # Which of Meta's rates the message went out at, for the ledger — see
    # `SendResult.billed_as` and 0063. `service` for everything Telegram does
    # too, where it is simply never read.
    billed_as: str = "service"

def outcome_for(result: SendResult, *, attempts: int, max_attempts: int = MAX_ATTEMPTS) -> Outcome:

    if result.ok:
        return Outcome(
            "sent",
            provider_msg_id=result.provider_msg_id,
            cost_micros=result.cost_micros,
            billed_as=result.billed_as or "service",
        )
    error = result.error or "unknown error"
    if result.recipient_gone:
        return Outcome("failed", error, stop_user=True)
    if not result.retryable:
        return Outcome("failed", error)
    if attempts >= max_attempts:
        return Outcome("failed", f"{error} (gave up after {attempts} attempts)")
    return Outcome("queued", error)

def withheld_share(row: Row) -> int | None:

    # The one place that decides whether anything is being held back. A full
    # share is not a restriction, so it is reported as no share at all.
    raw = row.get("delivery_share")
    return int(raw) if raw is not None and int(raw) < 100 else None

def listing_view(row: Row) -> ListingView:

    share = withheld_share(row)

    return ListingView(
        listing_id=(None if row.get("listing_id") is None else int(row["listing_id"])),
        image_url=row.get("image_url"),
        wa_media_id=row.get("wa_media_id"),
        price_pcm=int(row["price_pcm"]),
        bedrooms=int(row["bedrooms"]),
        property_type=row["property_type"],
        postcode=row.get("postcode"),
        lat=row.get("lat"),
        lng=row.get("lng"),
        district=row["postcode_district"],
        zone=row["tfl_zone"],
        available_from=row["available_from"],
        furnished=row["furnished"] or "unknown",
        pets_allowed=row["pets_allowed"],
        bills_included=row["bills_included"],
        min_tenancy_months=row["min_tenancy_months"],
        source_display=row["source_display"],
        is_landlord_direct=row["is_landlord_direct"],
        url=row["url"],
        bathrooms=row.get("bathrooms"),
        deposit_pcm=row.get("deposit_pcm"),

        area=(row.get("raw") or {}).get("location"),
        address=(row.get("raw") or {}).get("address"),
        size_text=(row.get("raw") or {}).get("size"),

        share=share,
        # Named only when something is actually withheld. A live trial and both
        # paid plans send everything, so a restricted trial is an ended trial.
        lapsed=(
            None
            if share is None
            else ("trial" if str(row.get("plan_key") or "") == "trial" else "plan")
        ),
    )

def checkout_for(conn: Conn, user_id: int) -> str:

    # The checkout page, whatever the message is read in.
    #
    # Telegram used to get a t.me deep link instead, which sent /start pay to
    # the bot: the bot answered with the price list and a link to this same
    # page. So a button labelled "Get full access" asked the person to send a
    # command, read the prices in a chat message, and only then arrive at the
    # page that states the prices — three steps to say one thing twice. The
    # link goes where the button says it goes.
    #
    # The token is the worker's own, and long-lived for the reason
    # `store.upgrade_token` gives: a button in a message is tapped whenever the
    # message is read.
    return checkout_link(store.upgrade_token(conn, user_id))

def listing_actions(
    view: ListingView, notification_id: int, link: str | None = None
) -> list[Action]:

    if view.share is not None and view.share < 100:
        return [Action(label="Get full access", url=link)] if link else []
    # Telegram deletes the message, so "Ignore" is honest there. WhatsApp does
    # not render this at all — see UNOFFERABLE in the whatsapp notifier — and
    # `short` is the wording it would use if it ever could.
    return [
        Action(
            label="Ignore",
            short="Not interested",
            callback=f"ignore:{notification_id}",
        )
    ]

def alert_for(row: Row, link: str | None = None) -> Alert | None:

    kind = ALERT_KINDS.get(str(row["kind"]))
    if kind != "listing":
        return None
    view = listing_view(row)
    return Alert(
        kind=kind, listing=view, actions=listing_actions(view, int(row["id"]), link)
    )

def digest_due(now: datetime | None = None) -> bool:

    return (now or datetime.now(DIGEST_ZONE)).astimezone(DIGEST_ZONE).hour >= DIGEST_HOUR

def interleave_by_user(batch: list[Row]) -> list[Row]:

    by_user: dict[int, list[Row]] = {}
    for row in batch:
        by_user.setdefault(int(row["user_id"]), []).append(row)
    if len(by_user) < 2:
        return batch

    out: list[Row] = []
    queues = list(by_user.values())
    while queues:

        for queue in queues[:]:
            out.append(queue.pop(0))
            if not queue:
                queues.remove(queue)
    return out

def drain(
    conn: Conn,
    run: Run,
    *,
    source_key: str | None = None,
    suppress: bool = False,
    dry_run: bool = False,
    limit: int = BATCH,
) -> str:

    with run.stage("notify", source_key=source_key) as stage:
        if suppress or dry_run:
            waiting = store.queued_count(conn)
            stage.set("suppressed", True)
            stage.set("waiting", waiting)
            reason = "dry run" if dry_run else "quiet hours"
            stage.log("info", f"{waiting} message(s) held: {reason}")
            return "ok"

        batch = store.claim_queued(conn, limit=limit, max_attempts=MAX_ATTEMPTS)
        stage.set("claimed", len(batch))
        if not batch:
            return "ok"

        notifiers: dict[str, Any] = {}
        # One checkout link per person per run. The token is now reused rather
        # than replaced, so asking per listing would return the same string
        # anyway — but it is a write apiece, and the answer cannot change
        # inside one run.
        links: dict[tuple[int, str], str] = {}

        gone: set[int] = set()
        status = "ok"

        for row in interleave_by_user(batch):
            channel = str(row["channel"])
            user_id = int(row["user_id"])
            if user_id in gone:
                store.mark_skipped(conn, int(row["id"]), "recipient unreachable")
                stage.count("skipped")
                continue
            if channel not in notifiers:
                notifiers[channel] = build_notifier(channel)
            notifier = notifiers[channel]

            if notifier is None:
                store.mark_failed(conn, int(row["id"]), f"no notifier for channel {channel}")
                stage.count("failed")
                stage.degrade(f"channel {channel} has no implementation")
                status = "degraded"
                continue
            if not row["address"]:
                store.mark_failed(conn, int(row["id"]), f"no {channel} address for the user")
                stage.count("failed")
                status = "degraded"
                continue

            if withheld_share(row) is not None and (user_id, channel) not in links:
                links[(user_id, channel)] = checkout_for(conn, user_id)
            alert = alert_for(row, links.get((user_id, channel)))
            if alert is None:
                store.mark_failed(
                    conn, int(row["id"]), f"nothing to render for kind {row['kind']}"
                )
                stage.count("failed")
                status = "degraded"
                continue
            if not notifier.supports(alert.kind):
                store.mark_failed(
                    conn, int(row["id"]), f"{channel} does not support {alert.kind}"
                )
                stage.count("failed")
                status = "degraded"
                continue

            result = notifier.send(
                Recipient(
                    channel=channel,
                    address=str(row["address"]),
                    last_inbound=row.get("last_inbound_at"),
                ),
                alert,
            )
            decision = outcome_for(result, attempts=int(row["attempts"]))
            if decision.stop_user:
                gone.add(user_id)
            _apply(conn, stage, int(row["id"]), user_id, decision)
            # A recipient who has blocked the bot or deleted their account is
            # not a message this run lost. There is no address left to deliver
            # to, and `_apply` has already done the only correct thing with
            # that: blocked the user, deactivated the subscriptions and skipped
            # what was queued. Calling it a degradation exits 1 — see
            # `_run_one` — so systemd records the unit as failed and
            # `OnFailure=` wakes somebody at whatever hour one person pressed
            # stop. The `recipient_gone` counter and the warn event beside it
            # are the record, and the Host tab is where it is read.
            #
            # Everything else here still degrades, because everything else is a
            # message that should have gone out and did not.
            if decision.status != "sent" and not decision.stop_user:
                status = "degraded"

    return status

def _apply(conn: Conn, stage: Any, notification_id: int, user_id: int, decision: Outcome) -> None:
    if decision.status == "sent":
        stage.count("sent")
        store.mark_sent(
            conn, notification_id,
            provider_msg_id=decision.provider_msg_id, cost_micros=decision.cost_micros,
            billed_as=decision.billed_as,
        )
        return

    assert decision.error is not None
    if decision.stop_user:

        stage.log("warn", f"user {user_id} is unreachable; subscriptions deactivated",
                  user_id=user_id)
        store.stop_user(conn, user_id, reason="recipient unreachable")
        store.mark_failed(conn, notification_id, decision.error)
        stage.count("recipient_gone")
        return

    if decision.status == "failed":
        stage.log("warn", f"delivery failed for user {user_id}: {decision.error}",
                  user_id=user_id)
        store.mark_failed(conn, notification_id, decision.error)
        stage.count("failed")
        return

    stage.log("info", f"delivery deferred for user {user_id}: {decision.error}", user_id=user_id)
    store.leave_queued(conn, notification_id, decision.error)
    stage.count("retry_later")

# How long before WhatsApp's window shuts to ask whether to carry on.
#
# Late, because `claim_queued` holds the alerts from the moment it is asked so
# that the question stays the last message in the conversation: every minute
# earlier is a minute of held listings. Asking earlier buys nothing else — a
# reply does not have to land inside the window, since anything inbound reopens
# it whenever it comes.
#
# Five minutes, not one cycle, is the floor. The question can only be sent
# while the window is still open, so this is the band a drain run has to land
# in; at one cycle a single late or skipped run stepped over it and left
# somebody never asked and unreachable until they wrote in by themselves. Five
# gives the one-minute cycle five chances. `ask_failed` is alerted on for the
# same reason.
CHECKIN_MINUTES = 5

# How much of a backlog is worth keeping. Two days, as a rolling window from
# now — not two days from whenever somebody replies. So the catch-up is always
# the last two days and never more, however long the window was shut.
BACKLOG_DAYS = 2

def watch_whatsapp_cost(conn: Conn, run: Run, *, dry_run: bool = False) -> None:
    """Trim a stale backlog, and say when somebody has become expensive.

    The caps themselves live in `claim_queued` — held, not refused, so nothing
    is lost and the day rolling over releases it. This is only the trimming and
    the telling.
    """

    with run.stage("cost", source_key="whatsapp") as stage:
        if dry_run:
            stage.set("suppressed", True)
            return

        stale = store.drop_stale_whatsapp(conn, days=BACKLOG_DAYS)
        stage.count("stale_dropped", stale)

        for row in store.costly_whatsapp(conn):
            user = int(row["user_id"])
            sent = int(row["sent"])
            paid = bool(row["paid"])

            if str(row["kind"]) == "allowance":
                # The one that is somebody else's loss rather than ours. Their
                # period has ended early, they have been told, and what is
                # wanted here is the chance to notice it before they write in.
                #
                # The allowance is named rather than just the count: "all 200"
                # against "all 900" is the difference between the week behaving
                # normally and a month that has burnt through its messages, and
                # the two need different reactions.
                allowance = row.get("allowance")
                how_many = f"all {allowance}" if allowance else "every message"
                what = (
                    f"⚠️ WhatsApp: subscriber #{user} has used {how_many} "
                    f"included in their {row['plan']} plan.\n"
                    "Their period has ended on messages rather than on days, so "
                    "alerts have stopped and they have been told. Renewing is "
                    "the only thing that restarts them."
                )
            else:
                what = (
                    f"⚠️ WhatsApp: subscriber #{user} has had {sent} messages today.\n"
                    + (
                        "They are paying, so delivery carries on."
                        if paid
                        else "They are not paying, so delivery is stopped until tomorrow."
                    )
                )

            stage.log("warn", f"whatsapp volume: user {user} {row['kind']} {sent}",
                      user_id=user)
            stage.count("alerted" if tell_ops(what) else "alert_failed")

def ask_before_the_window_shuts(
    conn: Conn, run: Run, *, dry_run: bool = False
) -> None:
    """The last chance to reach a WhatsApp subscriber before we cannot.

    With no approved templates, nothing at all can be sent outside the 24-hour
    window — so alerts queue up and wait. This asks, while there is still time,
    whether they want them; either button is an inbound message, which reopens
    the window and releases everything held.
    """

    with run.stage("checkin", source_key="whatsapp") as stage:
        if dry_run:
            stage.set("suppressed", True)
            return

        due = store.closing_windows(conn, minutes=CHECKIN_MINUTES)
        stage.set("closing", len(due))
        if not due:
            return

        notifier = build_notifier("whatsapp")
        if notifier is None:
            stage.degrade("whatsapp is not configured; cannot ask anybody")
            return

        for row in due:
            user_id = int(row["user_id"])
            # Marked before sending, not after: a send that succeeded and then
            # failed to be recorded would be asked again on the next run, and
            # twice in five minutes reads as a malfunction. It is also what
            # holds the alerts back while the question waits to be answered,
            # so it has to be standing before anything else is delivered.
            store.mark_window_asked(conn, user_id)

            result = notifier.send(
                Recipient(
                    channel="whatsapp",
                    address=str(row["address"]),
                    last_inbound=row.get("last_inbound_at"),
                ),
                Alert(
                    kind="expiring",
                    text=checkin_notice(),
                    actions=[
                        Action(label="🔔 Keep searching", short="Keep searching",
                               callback="continue"),
                        Action(label="🏠 I found a place", short="Found a place",
                               callback="found"),
                    ],
                ),
            )
            if result.ok:
                store.record_wa_message(
                    conn, user_id, "checkin",
                    provider_msg_id=result.provider_msg_id,
                    billed_as=result.billed_as or "service",
                )
                stage.count("asked")
                continue

            # Undone, not left standing. A question that was not delivered must
            # not be the reason the alerts stay held, and the window is about to
            # shut: this is the last chance to reach this person at all, so it
            # is worth waking somebody rather than counting it and moving on.
            store.unmark_window_asked(conn, user_id)
            stage.count("ask_failed")
            stage.log("warn", f"check-in not delivered to user {user_id}; "
                              "their window shuts unasked", user_id=user_id)
            tell_ops(
                f"⚠️ WhatsApp: could not ask subscriber #{user_id} whether to "
                "carry on, and their 24-hour window is about to shut. Until "
                "they write in, nothing can be sent to them."
            )

def worth_a_template(row: Row) -> bool:
    """Whether this notice may be bought as a marketing template.

    An ended period on a plan somebody paid for: yes. They are owed the
    sentence saying the alerts stopped and the tap that resumes them, and the
    only route to somebody who has not written in for a day is the template.

    A trial: no. Six cents a head to tell somebody who never paid that a free
    thing has finished, when the warning before the end has already gone out
    inside the window — see `claim_plan_notices`, which treats the window
    shutting as a deadline of its own for exactly that reason.

    The warning itself, `hour`: no, and not as a policy. `expiring` has no
    approved template at all, so there is nothing here to allow.

    One function because two places ask: the alert that is built, and
    `reachable_later`, which decides whether a refusal is worth another go.
    Asked twice and answered twice, they would eventually answer differently
    and the difference would be a notice retried for ever or never at all.
    """

    return str(row["stage"]) in ("expired", "spent") and str(row["plan"]) != "trial"

# How little a trial has to have delivered for another day of it to be worth
# offering. Ten messages, counting everything Meta charged us for in the
# period — the same number `user_entitlement.messages_used` reports and the
# same thing the thirty is an allowance of. See 0071 for why one definition of
# "a message" and not two.
#
# A constant and not a row in `plans`, for the reason `NOTICE_LEAD_MINUTES`
# and `CHECKIN_MINUTES` are: it is a rule about when to say something, read by
# the one function that says it, and nothing outside this file asks.
GIFT_MESSAGES = 10

def owed_a_free_day(row: Row) -> bool:
    """Whether this notice is followed by the offer of one more free day.

    Four questions, and all four have to be yes.

    WhatsApp, because the gift answers a cost that only exists there: the
    trial is one day long because Meta bills per message — 0038 — and one
    quiet day is how somebody ends up having seen nothing. On Telegram the
    trial runs a week — 0077 — and what follows it is the lapsed tier's share
    of the matches rather than silence, so there is nothing here to repair.

    The trial, and not a subscription. A month that delivered ten messages is
    a filter too tight or a quiet market, and the answer to that is /update,
    not another month of the same filter for free.

    The warning stage, `hour`, and never the expiry. On WhatsApp the expiry
    notice for a trial is the one message that cannot be delivered — the
    window shuts as the trial ends and `worth_a_template` will not buy a
    template to tell somebody a free thing has finished — so an offer attached
    to it would be an offer nobody receives. The warning is five minutes
    earlier and inside the window by construction; see `claim_plan_notices`.

    And once per account for ever, which is `trial_gift_at`. The gift moves
    `plan_until` by a day, so the extended trial is a fresh period with its own
    `hour` warning at the end of it — without this column that warning would
    carry another gift, and so would the one after it.
    """

    return (
        str(row["channel"]) == "whatsapp"
        and str(row["plan"]) == "trial"
        and str(row["stage"]) == "hour"
        and row.get("trial_gift_at") is None
        and int(row["messages_used"] or 0) <= GIFT_MESSAGES
    )

def offer_a_free_day(conn: Conn, row: Row, notifier: Any, stage: Any) -> None:
    """Send the gift offer, after the warning it follows.

    A second message rather than two more lines on the first, because the two
    cannot be one: WhatsApp carries a url button or reply buttons and never
    both, and the warning's button is the checkout link. Splitting them is also
    what makes the order readable — the trial is ending, and then, separately,
    here is another day of it.

    No claim of its own. It rides on the `hour` notice's claim, which the
    warning has already spent, so a send that fails here is an offer nobody
    hears: `trial_gift_at` stays NULL but the stage does not come round again
    while `plan_until` stands. That is the cost of not giving one message two
    claims to coordinate, and the window is open — the warning has just gone
    through it — so the failures this leaves on the table are the rare ones.

    Billed like any other message in the period. It is the second of two and it
    is sent to somebody who has had almost nothing, so the two together are
    still inside the day's thirty.
    """

    user_id = int(row["user_id"])
    result = notifier.send(
        Recipient(
            channel=str(row["channel"]),
            address=str(row["address"]),
            last_inbound=row.get("last_inbound_at"),
        ),
        Alert(
            kind="expiring",
            text=gift_offer(),
            # A reply button and not a link: the tap is an inbound message,
            # which is both how the gift is claimed and what reopens the
            # 24-hour window it is spent in. A url button would send us
            # nothing and leave the window shut on a trial we had just
            # extended — the mistake 0070 records about the notice template.
            actions=[
                Action(label=GIFT_BUTTON, short=GIFT_BUTTON, callback=GIFT_TAP)
            ],
        ),
    )
    if result.ok:
        store.record_wa_message(
            conn, user_id, "notice",
            provider_msg_id=result.provider_msg_id,
            billed_as=result.billed_as or "service",
        )
        stage.count("free_day_offered")
        return

    # Info and not warn. The offer is a kindness on top of a notice that was
    # delivered, so a refusal here costs somebody a day they did not know was
    # coming — worth counting, and not worth waking anybody.
    stage.count("free_day_not_offered")
    stage.log(
        "info",
        f"the free extra day was not offered to user {user_id}: {result.error}",
        user_id=user_id,
    )

def reachable_later(row: Row) -> bool:
    """Whether handing a plan notice back is a retry with somewhere to land.

    Telegram always: a failure there is a failure of the moment.

    WhatsApp while the 24-hour window is open, because inside it anything can
    be said. Outside it, only where a template may be bought — an ended paid
    plan — because there a refusal is Meta's answer to a request that is
    allowed to be made again, which is what a retry is.

    Outside the window with no template to buy, a shut window is not a delay,
    it is the absence of a route, and nothing will open it for the person this
    notice is about: `closing_windows` stops asking "how is the search going?"
    within the hour before a plan ends and does not ask a lapsed account at
    all, which is precisely who these notices are for. So that case keeps its
    claim rather than asking Meta the same impossible question every five
    minutes until the account is deleted.

    What was given up with it is the chance that somebody writes in unprompted
    during that hour; what was bought is that the warning before the end goes
    out on the first attempt whenever the window is open — and on WhatsApp
    that warning is the last message that can arrive rather than merely one
    that usually does.
    """

    if str(row["channel"]) != "whatsapp":
        return True
    return window_open(row.get("last_inbound_at")) or worth_a_template(row)

def notify_plan_changes(conn: Conn, run: Run, *, dry_run: bool = False) -> None:

    with run.stage("expire") as stage:
        if dry_run:
            stage.set("suppressed", True)
            return
        if digest_due():
            for row in store.daily_digests(conn):
                notifier = build_notifier(str(row["channel"]))
                if notifier is None or not row["address"]:
                    stage.count("digest_unreachable")
                    continue

                paid = bool(row["paid"])
                share = int(row["delivery_share"] or 0)

                # Nothing is being withheld, so there is nothing the summary
                # can tell somebody they missed and no link worth tapping: the
                # day's alerts already said everything this would, one at a
                # time, as it happened. Full access is the share and not
                # `paid` — a live trial is not paid and is not restricted
                # either, the same reason the upgrade button below reads the
                # share.
                #
                # Telegram only. On WhatsApp the digest carries "Keep
                # searching", and that tap is what reopens the 24-hour window
                # — there the message earns its place by existing, whatever it
                # says. `daily_digests` has already written the claim, so this
                # is "not sent today" rather than "tried again every minute
                # until midnight".
                #
                # A quiet day still goes out to everybody: no alerts and no
                # digest is indistinguishable from a bot that has stopped, and
                # the usual cause is a filter that is too tight, which is the
                # one thing worth saying then.
                if (
                    share >= 100
                    and int(row["matched"]) > 0
                    and str(row["channel"]) == "telegram"
                ):
                    stage.count("digest_nothing_to_say")
                    continue

                # Two taps that change something: the search, or whether there
                # is one.
                #
                # "I found a place" used to sit between them, where it was the
                # easiest of the three to hit by accident — and hitting it
                # stops the alerts. `row` is Telegram's layout; WhatsApp stacks
                # whatever it is given and ignores the number.
                actions = [
                    Action(label="✏️ Change search", short="Change search",
                           callback="change", row=0),
                    Action(label="⏸️ Pause alerts", short="Pause alerts",
                           callback="pause", row=0),
                ]

                # "Keep searching" is a WhatsApp button, and on WhatsApp it is
                # the reason this message is worth its own charge: the tap is an
                # inbound message, and an inbound message reopens the 24-hour
                # window.
                #
                # On Telegram it answers a question nobody reading this has.
                # The alerts are not stopped and nothing is being asked — the
                # share keeps delivering its part of what matches, which is what
                # the line above has just counted — so "keep searching" offers to
                # resume something that is still running. It changed nothing to
                # match: `keepSearching` in the Telegram webhook replies with the
                # criteria card, and pausing has its own button here and its own
                # /resume. A third of the keyboard spent saying "yes, carry on"
                # is a third taken from the one button that does something.
                #
                # The webhook still answers `continue`, deliberately: every
                # digest already sent carries the button, and a tap on last
                # week's that fell through to "that message is out of date"
                # would be this change breaking the past.
                if str(row["channel"]) == "whatsapp":
                    actions.append(
                        Action(label="🔔 Keep searching", short="Keep searching",
                               callback="continue", row=1)
                    )

                # Only when something is actually being withheld. `paid` was the
                # wrong test: a live trial is not paid but is not restricted
                # either, so the button turned up next to a report that said
                # nothing was missing — an upgrade prompt for access somebody
                # already has.
                if share < 100:
                    actions.insert(
                        0,
                        Action(
                            label="Upgrade today for full access",
                            url=checkout_for(conn, int(row["user_id"])),
                        ),
                    )

                result = notifier.send(
                    Recipient(
                        channel=str(row["channel"]),
                        address=str(row["address"]),
                        last_inbound=row.get("last_inbound_at"),
                    ),
                    Alert(
                        kind="expiring",
                        text=digest_notice(
                            int(row["matched"]), int(row["sent"] or 0), share,
                            paid=paid,
                        ),
                        actions=actions,
                    ),
                )
                if result.ok and str(row["channel"]) == "whatsapp":
                    # A digest is a message Meta charges for, so it is in the
                    # ledger and against the allowance like any other — see
                    # 0063. It is also the one message here nobody asked for,
                    # which is why `daily_digests` now stops offering it to a
                    # WhatsApp plan that is not live: a summary saying nothing
                    # matched, billed to us, sent for ever.
                    store.record_wa_message(
                        conn, int(row["user_id"]), "digest",
                        provider_msg_id=result.provider_msg_id,
                        billed_as=result.billed_as or "service",
                    )
                stage.count("digest_sent" if result.ok else "digest_failed")
        else:
            stage.count("digest_not_due")

        due = store.claim_plan_notices(conn)
        stage.set("notices", len(due))
        for row in due:
            notice_stage = str(row["stage"])
            notifier = build_notifier(str(row["channel"]))
            if notifier is None or not row["address"]:
                # Given back, so an address added later still gets the notice.
                store.release_plan_notice(
                    conn, int(row["user_id"]), notice_stage, row["plan_until"]
                )
                stage.count("unreachable")
                continue
            share = (
                None if row.get("lapsed_share") is None else int(row["lapsed_share"])
            )
            # A button, not a line of url in the body. A link written out in a
            # message is a link somebody has to select and copy, and on the one
            # message whose whole purpose is the tap, that was the tap missing.
            # Telegram draws it as an inline button; WhatsApp, inside its
            # window, as its one cta_url — and the notifier leaves it out of the
            # text it is already drawn on.
            #
            # The token is taken rather than the link, and the link built from
            # it, because a template button is declared as a fixed url plus one
            # variable and is given the variable alone. Two calls would be two
            # tokens — `upgrade_token` extends a live one rather than replacing
            # it, so they would in fact be the same string, but a reader should
            # not have to know that to believe the button and the link go to
            # the same place.
            token = store.upgrade_token(conn, int(row["user_id"]))
            link = checkout_link(token)
            result = notifier.send(
                Recipient(
                    channel=str(row["channel"]),
                    address=str(row["address"]),
                    # Without this every plan notice on WhatsApp took the
                    # closed-window path, whatever the window was actually
                    # doing — and the hour warning has no template, so the one
                    # message carrying the payment button was refused for
                    # everybody. See `claim_plan_notices`.
                    last_inbound=row.get("last_inbound_at"),
                ),
                Alert(
                    # A spent allowance is an ended period, so it travels as
                    # one: same template on a channel that can only send
                    # templates, same words, same button.
                    kind=(
                        "expired"
                        if notice_stage in ("expired", "spent")
                        else "expiring"
                    ),
                    # Whether this one is worth buying a marketing template for
                    # when the window is shut and there is no other route —
                    # see `worth_a_template`, which `reachable_later` asks as
                    # well.
                    billable_template=worth_a_template(row),
                    # The template's button is a fixed url and one variable, so
                    # it is given the token and not the link `actions` carries.
                    checkout_token=token,
                    text=notice_for(
                        str(row["plan"]),
                        notice_stage,
                        share,
                        link,
                        allowance=(
                            None if row.get("message_allowance") is None
                            else int(row["message_allowance"])
                        ),
                    ),
                    actions=[
                        Action(
                            label="💎 Get full access",
                            short="Get full access",
                            url=link,
                        )
                    ],
                ),
            )
            if result.ok:
                # The claim says this was attempted; this says it arrived, and
                # that is the difference `claim_plan_notices` reads to decide
                # whether an ended period has already been announced. Without
                # it a `spent` notice nobody received would cancel the
                # `expired` one too, and the period would be announced to
                # nobody at all. See 0066.
                store.mark_plan_notice_delivered(
                    conn, int(row["user_id"]), notice_stage, row["plan_until"]
                )
                if str(row["channel"]) == "whatsapp":
                    # The one message here that can go out at either rate: an
                    # ended paid plan reaching somebody who has not written in
                    # for a month travels as the notice template, which carries
                    # a payment button and is therefore billed as marketing —
                    # three times a message inside the window. Which rate it
                    # actually was comes back on the result, because only the
                    # notifier knows which payload it sent. See 0066.
                    store.record_wa_message(
                        conn, int(row["user_id"]), "notice",
                        provider_msg_id=result.provider_msg_id,
                        billed_as=result.billed_as or "service",
                    )
                stage.count(f"sent_{notice_stage}")

                # And, for a trial that barely reached anybody, one more day of
                # it. After the warning and never instead of it: the person is
                # told their trial is ending and then offered another day,
                # which is an order that only works in that direction. Only
                # once the warning was actually delivered, too — an offer that
                # arrives on its own is an offer with nothing to be about. See
                # `owed_a_free_day`.
                if owed_a_free_day(row):
                    offer_a_free_day(conn, row, notifier, stage)
            else:
                # The claim is given back only when the same send could work
                # later, which on WhatsApp means the window is open and
                # something else went wrong — a timeout, a 5xx, a rate limit.
                # A shut window is not that: with no templates there is no
                # second path, nothing reopens it for somebody whose plan has
                # ended, and a notice handed back on every drain is the same
                # refusal thirty times an hour for ever. It keeps its claim,
                # and the hour stage turns into the expiry stage by itself —
                # a fresh claim, tried again, against whatever the window is
                # doing by then. See `store.release_plan_notice`.
                if result.retryable and reachable_later(row):
                    store.release_plan_notice(
                        conn, int(row["user_id"]), notice_stage, row["plan_until"]
                    )
                    # Info, not warn, and for the same reason `_apply` draws
                    # that line: this one is tried again on the next drain, so
                    # thirty warnings an hour about something that may well
                    # succeed in two minutes is how a log stops being read.
                    # The unreachable case is below, counted once and warned
                    # about once, because that one is worth reading.
                    stage.count("send_deferred")
                    stage.log(
                        "info",
                        f"the {notice_stage} plan notice for user "
                        f"{row['user_id']} is waiting: {result.error}",
                        user_id=int(row["user_id"]),
                    )
                    continue
                # A shut WhatsApp window is the one failure here that is a
                # decision rather than a fault. Without an approved template
                # there is no route out of it — and `claim_plan_notices` now
                # treats the window shutting as a deadline of its own for
                # exactly this reason, so what this notice would have said has
                # already gone out while somebody could still read it. Counted,
                # so the dashboard keeps seeing it; info, so the log stops
                # asking somebody to fix what was chosen.
                #
                # `result.retryable` is what keeps this to the window-shaped
                # failures. A permanent error with the window shut — a number
                # that is not on WhatsApp, a 131047 — is a fault like any
                # other and still earns the warning below.
                if result.retryable and not reachable_later(row):
                    stage.count("window_shut")
                    stage.log(
                        "info",
                        f"the {notice_stage} plan notice for user "
                        f"{row['user_id']} was not sent: {result.error}. "
                        "Expected — the notice sent before the window shut is "
                        "the one that carries this.",
                        user_id=int(row["user_id"]),
                    )
                    continue
                stage.count("send_failed")
                stage.log(
                    "warn",
                    f"could not send the {notice_stage} plan notice to user "
                    f"{row['user_id']}: {result.error}",
                    user_id=int(row["user_id"]),
                )

__all__ = [
    "alert_for", "arrival_line", "ask_before_the_window_shuts", "checkout_for",
    "criteria_line", "drain",
    "watch_whatsapp_cost",
    "in_share", "interleave_by_user",
    "listing_view",
    "notify_plan_changes",
    "offer_a_free_day", "outcome_for", "owed_a_free_day",
    "queue_matches", "seed_new_subscriptions", "signup_notice",
    "withheld_share",
]
