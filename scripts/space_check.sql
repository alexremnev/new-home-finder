-- space_check.sql — where the 535MB is, and how much of it is recoverable
-- without deleting anything. Read-only; paste into Supabase → SQL Editor.
--
-- The dashboard says 0.52GB used against a 0.5GB free-plan allowance, and
-- names five tables: listings 162MB, source_messages 92MB, job_stages 78MB,
-- job_events 72MB, job_runs 70MB — 474MB of the 535MB between them. That is
-- the question this file answers, in the only order that matters:
--
--   1. how much of each table is live rows and how much is dead space that a
--      VACUUM FULL would hand straight back. The run-log trio is written as
--      INSERT-then-UPDATE on every single row, so a large share of it is
--      expected to be the second copy of a row nobody reads.
--   2. which COLUMNS carry the bytes, so that trimming is aimed rather than
--      guessed. On `listings` the suspects are `raw` and `description`.
--   3. what retention would actually buy, per table, per day.
--
-- Nothing here writes, and nothing here needs a superuser.
--
-- ── how to run it ────────────────────────────────────────────────────────
--
-- One section at a time. The Supabase SQL Editor does not reliably surface a
-- result per statement when several are pasted together — the first run of
-- this file returned sections 1, 7 and 8 and silently dropped the rest, which
-- are the ones that matter. Select a section and run it alone.
--
-- Section 2b is the merged "sizes and dead space together" query, and is the
-- one to run first if only one gets run.

-- ── 1. the total, as Supabase counts it ──────────────────────────────────
--
-- `pg_database_size` is the number on the dashboard, and it includes dead
-- space. A table that has had a million rows deleted out of it still occupies
-- every page it ever occupied until it is rewritten: plain VACUUM marks the
-- space reusable by that same table, it does not give it back to the
-- filesystem. So "database size" and "data we are keeping" are two different
-- numbers, and the gap between them is the cheapest thing to recover.

SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;

-- ── 2. per table: total, heap, TOAST, indexes ────────────────────────────
--
-- TOAST is broken out on purpose. Long text and JSONB above ~2kB are stored
-- out of line and compressed, and they do not appear in the heap figure at
-- all — so a table that looks modest in `heap` can be enormous in `total`.
-- For `listings` (raw JSONB, description) and `source_messages` (body) this
-- is the column to read first.

SELECT c.relname                                               AS table_name,
       pg_size_pretty(pg_total_relation_size(c.oid))           AS total,
       pg_size_pretty(pg_relation_size(c.oid))                 AS heap,
       pg_size_pretty(coalesce(pg_total_relation_size(c.reltoastrelid), 0)) AS toast,
       pg_size_pretty(pg_indexes_size(c.oid))                  AS indexes,
       c.reltuples::bigint                                     AS approx_rows,
       CASE WHEN c.reltuples > 0
            THEN pg_size_pretty(
                     (pg_total_relation_size(c.oid) / c.reltuples)::bigint)
       END                                                     AS per_row
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'r'
 ORDER BY pg_total_relation_size(c.oid) DESC
 LIMIT 20;

-- ── 2b. the same thing and the dead space, in one result ─────────────────
--
-- Sections 2 and 3 joined, because one run that answers the whole question
-- beats two that each answer half of it. Read `dead_share` first: that is the
-- fraction of the table a VACUUM FULL would hand straight back, and on
-- `job_runs` and `job_stages` it should be high — both take an INSERT when a
-- run starts and an UPDATE when it finishes, so every row has made at least
-- two tuples of which one is garbage, and the purge then deletes thirty days
-- of them in a night.

SELECT c.relname                                             AS table_name,
       pg_size_pretty(pg_total_relation_size(c.oid))         AS total,
       pg_size_pretty(pg_relation_size(c.oid))               AS heap,
       pg_size_pretty(coalesce(pg_total_relation_size(c.reltoastrelid), 0))
                                                             AS toast,
       pg_size_pretty(pg_indexes_size(c.oid))                AS indexes,
       s.n_live_tup,
       s.n_dead_tup,
       round(s.n_dead_tup::numeric
             / nullif(s.n_live_tup + s.n_dead_tup, 0), 3)     AS dead_share,
       s.last_autovacuum
  FROM pg_class c
  JOIN pg_namespace n      ON n.oid = c.relnamespace
  LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
 WHERE n.nspname = 'public' AND c.relkind = 'r'
 ORDER BY pg_total_relation_size(c.oid) DESC
 LIMIT 15;

-- ── 3. live rows against dead ones — what VACUUM FULL would return ───────
--
-- `dead_share` is the headline. Every `job_runs` row is inserted when a run
-- starts and updated when it finishes, and every `job_stages` row the same, so
-- each has produced at least two heap tuples of which one is garbage; the
-- nightly purge then deletes thirty days of them at once. A share near 0.5 on
-- those two is the expected shape, not a surprise.
--
-- `est_reclaimable` is deliberately crude — dead tuples times the average live
-- row width. It is here to answer "is this worth a lock" and nothing finer.

SELECT relname AS table_name,
       n_live_tup, n_dead_tup,
       round(n_dead_tup::numeric
             / nullif(n_live_tup + n_dead_tup, 0), 3)          AS dead_share,
       pg_size_pretty(
           (n_dead_tup * (pg_relation_size(relid)
                          / nullif(n_live_tup + n_dead_tup, 0)))::bigint
       )                                                       AS est_reclaimable,
       last_vacuum, last_autovacuum, autovacuum_count
  FROM pg_stat_user_tables
 ORDER BY n_dead_tup DESC
 LIMIT 15;

-- ── 4. which columns carry the bytes ─────────────────────────────────────
--
-- `avg_width` is the planner's own measurement, taken by ANALYZE, in bytes per
-- value — and for a TOASTed column it is the width of the *pointer*, not of
-- the datum, so a 40-byte `raw` here can still be megabytes on disk. Read it
-- as a ranking of the inline columns and cross-check the big text and JSONB
-- against section 5 below.
--
-- Run ANALYZE listings; first if `last_analyze` in section 3 is old, or these
-- numbers describe a table from weeks ago.

SELECT tablename, attname, avg_width, null_frac,
       pg_size_pretty(
           (avg_width * (SELECT reltuples
                           FROM pg_class c
                           JOIN pg_namespace n ON n.oid = c.relnamespace
                          WHERE c.relname = s.tablename
                            AND n.nspname = 'public'))::bigint
       ) AS est_inline_total
  FROM pg_stats s
 WHERE schemaname = 'public'
   AND tablename IN ('listings', 'source_messages', 'job_events',
                     'job_runs', 'job_stages')
 ORDER BY avg_width DESC
 LIMIT 25;

-- ── 5. the TOASTed columns, measured rather than estimated ───────────────
--
-- The real size of the big ones. `pg_column_size` is the stored size after
-- compression, which is the only figure worth acting on — `length()` would
-- describe a string that does not exist on disk in that form.
--
-- Sampled over the most recent 5,000 listings rather than all of them: the
-- point is bytes per row, and a sample gives that for a fraction of the IO.
-- Multiply by the row count from section 2 to project the whole table.

SELECT count(*)                                      AS sampled,
       pg_size_pretty(avg(pg_column_size(raw))::bigint)         AS avg_raw,
       pg_size_pretty(avg(pg_column_size(description))::bigint) AS avg_description,
       pg_size_pretty(avg(pg_column_size(title))::bigint)       AS avg_title,
       pg_size_pretty(sum(pg_column_size(raw))::bigint)         AS sample_raw_total,
       pg_size_pretty(sum(pg_column_size(description))::bigint) AS sample_desc_total
  FROM (SELECT raw, description, title
          FROM listings
         ORDER BY id DESC
         LIMIT 5000) recent;

SELECT count(*)                                            AS sampled,
       pg_size_pretty(avg(pg_column_size(body))::bigint)    AS avg_body,
       pg_size_pretty(avg(pg_column_size(links))::bigint)   AS avg_links,
       pg_size_pretty(sum(pg_column_size(body))::bigint)    AS sample_body_total
  FROM (SELECT body, links
          FROM source_messages
         ORDER BY id DESC
         LIMIT 5000) recent;

-- Which keys `raw` actually holds, and how much each costs. Only three are
-- ever read — `location`, `address` and `size`, in worker/pipeline/outbox.py
-- — so everything else on this list is the price of being able to reparse
-- history without re-fetching it.

SELECT key,
       count(*)                                           AS rows_with_key,
       pg_size_pretty(sum(pg_column_size(value))::bigint) AS sampled_total
  FROM (SELECT raw FROM listings ORDER BY id DESC LIMIT 5000) recent,
       LATERAL jsonb_each(recent.raw)
 GROUP BY key
 ORDER BY sum(pg_column_size(value)) DESC
 LIMIT 20;

-- ── 6. what each day of retention costs ──────────────────────────────────
--
-- Retention is currently 60 days for data and 30 for the run log
-- (worker/pipeline/purge.py). This is the per-day price of both, which turns
-- "shorten it" from a feeling into a number of megabytes.

SELECT 'job_runs'   AS tbl, started_at::date AS day, count(*) AS rows
  FROM job_runs  GROUP BY 2 ORDER BY 2 DESC LIMIT 10;

SELECT 'job_events' AS tbl, ts::date AS day, count(*) AS rows,
       count(*) FILTER (WHERE level IN ('debug', 'info')) AS chatter
  FROM job_events GROUP BY 2 ORDER BY 2 DESC LIMIT 10;

SELECT 'job_stages' AS tbl, started_at::date AS day, count(*) AS rows
  FROM job_stages GROUP BY 2 ORDER BY 2 DESC LIMIT 10;

-- How much of the run log is a tick that found nothing to do. `drain` and
-- `rollup` fire every two minutes whether or not there is work, and a row
-- saying "ran, did nothing" costs the same as one saying something.

SELECT job,
       count(*)                                                  AS runs,
       count(*) FILTER (WHERE counters = '{}'::jsonb)            AS did_nothing,
       round(count(*) FILTER (WHERE counters = '{}'::jsonb)::numeric
             / nullif(count(*), 0), 3)                           AS idle_share
  FROM job_runs
 WHERE started_at > now() - interval '7 days'
 GROUP BY job
 ORDER BY runs DESC;

-- ── 7. indexes nobody reads ──────────────────────────────────────────────
--
-- Space as well as IO: each of these takes its share of a ~200MB page cache
-- and of a 500MB allowance. `indisunique` is here so a UNIQUE constraint doing
-- real work is not mistaken for dead weight.

SELECT s.relname      AS table_name,
       s.indexrelname AS index_name,
       s.idx_scan,
       i.indisunique  AS is_unique,
       pg_size_pretty(pg_relation_size(s.indexrelid)) AS size
  FROM pg_stat_user_indexes s
  JOIN pg_index i ON i.indexrelid = s.indexrelid
 WHERE s.idx_scan < 50
 ORDER BY pg_relation_size(s.indexrelid) DESC
 LIMIT 25;

-- ── 8. how long these numbers have been accumulating ─────────────────────

SELECT stats_reset, now() - stats_reset AS counting_for
  FROM pg_stat_database
 WHERE datname = current_database();
