-- 0077_a_telegram_week.sql — seven days of trial on Telegram, one on WhatsApp.
--
-- Apply after 0076.
--
-- ── what changes ──────────────────────────────────────────────────────────
--
-- `trial.duration_days` goes from two to seven. Nothing else: every figure the
-- landing page, the bot and the sign-up card show is read off this row, which
-- is what 0006 put it here for and what made 0018 four lines instead of a
-- deploy. The trial still starts on the first alert rather than on the form —
-- `beginSubscription` — so the week is a week of alerts and not a week of
-- somebody not having pressed the button.
--
-- ── why seven, against 0018 ───────────────────────────────────────────────
--
-- 0018 cut the trial from seven days to two, and its argument was that a week
-- of free alerts is a week in which the paid plan is never considered. That
-- argument assumed the trial's job is to demonstrate the alerts, which it does
-- within a day. It is not what the trial is actually up against: somebody
-- hunting a flat is deciding whether to keep paying attention to a channel,
-- and two days of alerts arriving during one working week is not a hunt. The
-- subscriber we want is the one who had a viewing booked off an alert before
-- the trial ended, and a booking takes more than two days to happen.
--
-- The cost of being wrong is bounded and one-sided: Telegram delivery is free
-- (0068 gates `message_allowance` on the channel for exactly this reason), so
-- five more trial days cost nothing per head. What they can cost is a sale —
-- which is the thing 0018 was protecting and the thing this trades away
-- knowingly.
--
-- ── the week is now free and also £4.99 ───────────────────────────────────
--
-- Worth saying out loud, because it is the real consequence rather than the
-- cost: `week` is seven days for £4.99 (0020, repriced since), and the trial
-- is now the same seven days for nothing. Somebody who has just had the free
-- week has no reason to buy the paid one — the month at £9.99 is the next
-- purchase up from a finished trial, and the week is left as what somebody who
-- returns later buys.
--
-- Left as it is, deliberately. Making the week eight days, or the trial five,
-- to keep the ladder tidy would be two pricing decisions riding on one
-- product decision, and the ladder is a row away in either case.
--
-- ── WhatsApp is untouched ─────────────────────────────────────────────────
--
-- `duration_days_whatsapp` stays at one and is restated below so this file
-- reads as the whole rule rather than half of it — the same reason 0038 stated
-- both lengths when it introduced the column. The length is per channel
-- because the cost is: Meta bills per message, so a free WhatsApp week on a
-- wide filter is a bill for somebody who may never subscribe. 0038's whole
-- argument, unchanged.
--
-- Which also leaves the one free extra day exactly where it was. It is offered
-- to a WhatsApp trial that delivered ten messages or fewer — `owed_a_free_day`
-- gates on the channel, not on the length — and a quiet Telegram week is not
-- the failure a quiet WhatsApp day is: what follows it is the lapsed tier's
-- share of the matches rather than silence.

BEGIN;

UPDATE plans
   SET duration_days = 7,
       duration_days_whatsapp = 1
 WHERE key = 'trial';

-- Nothing else to do, and nothing to reset. `plan_notices` is keyed by
-- `plan_until` (0008), so a trial already running keeps the two days it was
-- started with and gets its warning at the end of them; only trials started
-- after this runs are a week. Backdating would mean moving `plan_until` on
-- live accounts, which is a gift and not a migration — the UPDATE in the
-- cheatsheet does it for a named person if anybody asks.

COMMIT;
