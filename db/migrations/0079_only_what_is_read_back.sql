-- 0079_only_what_is_read_back.sql — stop storing what nothing ever selects.
--
-- Apply after 0078.
--
-- The database is 521 MB against a 500 MB free-plan allowance, and `listings`
-- is 152 MB of it: 119 MB of heap over 143,504 rows, which is 829 bytes a row.
-- TOAST is 32 kB, so none of that is out of line — every byte of it is in the
-- heap, compressed, and read into the page cache whenever a row is touched.
--
-- Two columns account for most of the difference between that and the ~300
-- bytes the typed fields need, and neither is read:
--
--   description  Written since 0001 and never once selected. It is not in
--                `_LISTING_VIEW_COLUMNS`, not in any admin query, not in the
--                text of an alert. The parsers read it off the page to find
--                `pets_allowed` and `furnished` and the column is what is left
--                over afterwards.
--
--   raw          Three keys are read — `location`, `address` and `size`, by
--                the alert renderer and by the district picker in
--                apps/web/lib/plans.ts. Everything else each source puts there
--                is not: `property_sub_type`, `added_or_reduced`,
--                `update_reason`, `published_on`, `outcode_in_address`, and
--                the Telegram feed's entire `fields` dict, which is a second
--                copy of the typed columns in string form.
--
-- ── the thing being given up ─────────────────────────────────────────────
--
-- `contracts.listing.RawListing` said the payload was kept "so history can be
-- reprocessed after a parser or prompt change without re-fetching". That is a
-- real property and this migration ends it: a parser change from here on is
-- replayed by re-fetching, or not at all. It is a deliberate trade against a
-- 500 MB ceiling, taken on 2026-12-05 — and the part that mattered most is
-- kept, because `source_messages.body` still holds the Telegram feed's own
-- text for a week (see KEEP_DAYS_BODIES), which is where a feed parser bug is
-- actually diagnosed.
--
-- ── how the space comes back ─────────────────────────────────────────────
--
-- Neither statement below returns anything to the filesystem on its own.
-- DROP COLUMN only marks the attribute dropped — the bytes stay in every
-- existing row until that row is rewritten — and the UPDATE writes a new
-- version of each row and leaves the old one dead. Both are made good by one
-- `VACUUM FULL`, at the bottom, which is where the 152 MB actually falls.
--
-- Run the UPDATE repeatedly until it reports 0. It is written to be safe to
-- run again: the WHERE finds only rows that still carry a key outside the
-- three, so a second run over a trimmed table matches nothing.

BEGIN;

ALTER TABLE listings DROP COLUMN IF EXISTS description;

COMMIT;

-- ── trim `raw`, in batches ───────────────────────────────────────────────
--
-- 20,000 rows at a time, so all 143,504 take about eight runs. One statement
-- over the lot is a single transaction long enough for the SQL Editor's
-- statement timeout to kill it, and a killed transaction rolls back every row
-- and achieves nothing. Repeat until it reports UPDATE 0.
--
-- To do it in one go instead, raise the limit for the session first — this is
-- the same work in one transaction, and it is safe to be interrupted because
-- the WHERE below never matches a row that has already been trimmed:
--
--   SET statement_timeout = '15min';   -- then the UPDATE with no LIMIT
--
-- `- 'key'` would be the other way to write this, but it needs every unwanted
-- key named and a source that adds one tomorrow would quietly reintroduce the
-- problem. Building the object from the keep-list cannot drift.

UPDATE listings
   SET raw = coalesce(
                 (SELECT jsonb_object_agg(k, raw -> k)
                    FROM unnest(ARRAY['location', 'address', 'size']) AS k
                   WHERE raw ? k),
                 '{}'::jsonb)
 WHERE id IN (
       SELECT id
         FROM listings
        WHERE EXISTS (
              SELECT 1 FROM jsonb_object_keys(raw) AS k
               WHERE k <> ALL (ARRAY['location', 'address', 'size']))
        LIMIT 20000
 );

-- ── and then hand the space back ─────────────────────────────────────────
--
-- Not from a migration: VACUUM cannot run inside a transaction block, and
-- FULL takes an ACCESS EXCLUSIVE lock for the length of the rewrite, so it
-- wants a stopped worker and somebody watching. There is room — 0.52 GB used
-- of a 2 GB provisioned disk, and the rewrite needs a second copy of the one
-- table it is working on.
--
--   VACUUM (FULL, ANALYZE) listings;          -- 152MB, after the UPDATE above
--   VACUUM (FULL, ANALYZE) source_messages;   -- 89MB, after a night of purge
--   VACUUM (FULL, ANALYZE) job_stages;        -- 78MB, after 0078 and a purge
--   VACUUM (FULL, ANALYZE) job_events;        -- 72MB
--   VACUUM (FULL, ANALYZE) job_runs;          -- 56MB
--
-- ANALYZE as well as FULL: a rewritten table has no statistics and the planner
-- guesses until it does.
--
-- The run-log three want one night of the new retention first: `KEEP_DAYS_RUNS`
-- in worker/pipeline/purge.py is 7 now, so the next purge has 23 days of runs
-- to remove — about 73,000, which is inside the 100,000-row cap and therefore
-- one night's work. Vacuuming them before that rewrites rows that are about to
-- be deleted anyway.
