-- 0078_indexes_nobody_reads.sql — 28MB of indexes no plan has ever used.
--
-- Apply after 0077.
--
-- Space, this time, not IO. The free plan allows 500MB of database and the
-- database is 521MB, so the first question is what can go without anybody
-- noticing, and seven indexes with a lifetime `idx_scan` of 0 are the answer
-- that costs nothing at all.
--
-- `pg_stat_database.stats_reset` is NULL on this instance, so these counters
-- run from the beginning rather than from some restart: zero here means zero
-- ever, not zero today. And an index no plan uses cannot be holding a plan up
-- — dropping it is neutral for every query that runs now, which is why this
-- goes first and the ones that trade something go after it.
--
-- Each one below is zero for a *reason*, and the reason is written down. An
-- index that is merely cold goes back to being used the next time the planner
-- wants it; an index that cannot be used is a different thing, and most of
-- these are the second kind.
--
-- ── what goes, and why it was never read ─────────────────────────────────
--
--   job_runs_host                  14 MB   (host, started_at DESC), 0040 0044
--
-- The biggest single index in the database, and the host panel it was added
-- for does not filter by host. `hostHealth` and the timeline beside it select
-- on `started_at` and on `counters ? 'host_mem_total'`
-- (apps/web/lib/admin-queries.ts) — `job_runs_recent` serves both. One host
-- writes this table, so a column recording which one is a label on a row, not
-- a thing anybody searches by. 14MB for 30 days of runs is also mostly dead
-- space; see the VACUUM note at the bottom.
--
--   listings_fingerprint          6.5 MB   partial, 0040
--
-- This one cannot be used, by construction. It is partial on
-- `duplicate_of IS NULL`, and the only query it exists for — the LATERAL in
-- `mark_duplicate` (worker/store.py) — constrains `duplicate_of` on the row
-- being marked, never on the candidates it searches. The planner can only use
-- a partial index when the query implies its predicate, so this one has been
-- unusable since the day 0040 added it.
--
-- Worth saying plainly: that means the fingerprint lookup has no index either.
-- Rebuilding it without the predicate is a separate decision with an IO case
-- rather than a space case behind it, and it is not taken here — the point of
-- this migration is that 6.5MB is being paid for nothing today.
--
--   listings_match                3.2 MB   partial, 0001
--
-- Written on day one for a matcher that turned out to work the other way
-- round. Nothing in the codebase filters `listings` by `postcode_district` in
-- SQL: the outbox selects candidates by id (`listings_for_matching`) and
-- applies district, price and bedrooms in Python, per subscription. So the
-- three columns this orders by are never a predicate.
--
--   source_messages_photo_pending 2.8 MB   partial, 0028
--
-- A live query (`messages_missing_photo`) and still zero. It asks for one
-- source, one chat, 'photo' in `media_kinds` and seven days of `received_at`;
-- this index offers `received_at DESC` and two IS NULLs, and the planner has
-- never once preferred it to the alternatives. Seven days of a table purged at
-- sixty is a small enough slice that it is right not to.
--
--   listings_floor_area           680 kB   partial, 0045
--   listings_postcode_wanted      408 kB   partial, 0056
--   site_visits_country            64 kB   0031
--
-- Housekeeping, in the spirit of 0076. `floor_area_sqft` is never a SQL
-- predicate for the same reason `listings_match` is not — the filter is
-- applied in Python. `listings_postcode_wanted` serves `scripts/fill_
-- postcodes.py`, a manual backfill that has already run; if it is ever run
-- again, one sequential pass is cheaper than carrying the index between now
-- and then. `site_visits_country` is a grouping the admin draws over a window
-- that `site_visits_day` already narrows.
--
-- ── what was left alone, deliberately ────────────────────────────────────
--
-- `job_events_pkey` showed 35 scans and 6.6MB, which looks like the same kind
-- of waste and is not: it is the primary key, the cascade from `job_runs` uses
-- it, and the purge deletes through it every night.
--
-- Everything on the report at 16 kB with `is_unique` true — `plans_one_default`,
-- `parse_schemas_one_live`, `payments_provider_ref`, the `*_pkey` list — is a
-- constraint doing real work. Zero scans there means nothing has violated the
-- rule, which is the point of it.
--
-- The `one_time_tokens_*` indexes belong to Supabase's own `auth` schema. Not
-- ours to drop.

BEGIN;

DROP INDEX IF EXISTS job_runs_host;
DROP INDEX IF EXISTS listings_fingerprint;
DROP INDEX IF EXISTS listings_match;
DROP INDEX IF EXISTS source_messages_photo_pending;
DROP INDEX IF EXISTS listings_floor_area;
DROP INDEX IF EXISTS listings_postcode_wanted;
DROP INDEX IF EXISTS site_visits_country;

COMMIT;

-- ── and then take the space back ─────────────────────────────────────────
--
-- DROP INDEX returns its files to the filesystem immediately, so these 28MB
-- are real the moment this commits. The tables are the opposite: a plain
-- VACUUM marks dead space reusable by the same table and never hands it back,
-- so thirty days of purged run logs and sixty of purged listings are still
-- occupying every page they ever did.
--
-- 14MB of index for 30 days of `job_runs` says how much of that there is —
-- that table takes an INSERT when a run starts and an UPDATE when it ends, so
-- every row has produced at least two tuples of which one is garbage.
--
-- VACUUM FULL is what gives it back, and it is not run from a migration: it
-- takes an ACCESS EXCLUSIVE lock for the length of the rewrite, so it wants a
-- stopped worker and somebody watching. There is room for it — 0.52GB used of
-- a 2GB provisioned disk, and the rewrite needs a second copy of the table it
-- is working on. One table at a time, largest first:
--
--   VACUUM (FULL, ANALYZE) job_stages;      -- 78MB
--   VACUUM (FULL, ANALYZE) job_events;      -- 72MB
--   VACUUM (FULL, ANALYZE) job_runs;        -- 70MB
--   VACUUM (FULL, ANALYZE) source_messages; -- 92MB
--   VACUUM (FULL, ANALYZE) listings;        -- 162MB
--
-- ANALYZE as well as FULL, because a rewritten table has no statistics and the
-- planner is guessing until it does.
