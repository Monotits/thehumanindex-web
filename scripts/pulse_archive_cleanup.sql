-- Pulse archive clean-up (optional, run by hand in the Supabase SQL editor).
--
-- The site already hides these problems when it reads the rows
-- (src/lib/pulse/weeks.ts). This fixes the rows themselves:
--   1. several briefings for the same country and ISO week
--   2. briefings for weeks 47-49 all published_at Dec 1, 2026
--
-- Sections A and B only read. Section C changes data; it ends in ROLLBACK, so
-- nothing is kept until you change that word to COMMIT.
-- Deleting a duplicate makes its /pulse/<slug> URL return 404.

-- Shared rule, same as coveredWeek() in the site code: ISO week in the slug,
-- else date in the slug, never later than the publication week.
CREATE TEMP VIEW pulse_weeks AS
WITH parsed AS (
  SELECT id, slug, country_code, locale, title, published_at,
    date_trunc('week', published_at AT TIME ZONE 'UTC')::date AS published_week,
    CASE
      WHEN slug ~* '\d{4}-w\d{1,2}(?!\d)'
        THEN to_date(regexp_replace(slug, '^.*?(\d{4})-[wW](\d{1,2})(?!\d).*$', '\1-\2'), 'IYYY-IW')
      WHEN slug ~ '\d{4}-\d{2}-\d{2}(?!\d)'
        THEN date_trunc('week', substring(slug from '(\d{4}-\d{2}-\d{2})')::date)::date
    END AS slug_week
  FROM commentary
  WHERE type = 'weekly_pulse'
)
SELECT *, LEAST(slug_week, published_week) AS covered_week,
  row_number() OVER (
    PARTITION BY country_code, locale, LEAST(slug_week, published_week)
    ORDER BY published_at DESC, id
  ) AS rn
FROM parsed
WHERE slug_week IS NOT NULL;

-- A. Duplicates the site hides (rn = 1 is the one it shows)
SELECT country_code, covered_week, rn, published_at, slug, title
FROM pulse_weeks w
WHERE EXISTS (SELECT 1 FROM pulse_weeks d
              WHERE d.country_code = w.country_code AND d.locale = w.locale
                AND d.covered_week = w.covered_week AND d.rn > 1)
ORDER BY covered_week DESC, country_code, rn;

-- B. Rows published in a later week than the one they cover
SELECT country_code, covered_week, published_at, slug
FROM pulse_weeks
WHERE covered_week < published_week
ORDER BY published_at DESC, country_code;

-- C. Apply
BEGIN;
DELETE FROM commentary WHERE id IN (SELECT id FROM pulse_weeks WHERE rn > 1);
-- Only the Dec 1 bulk publish: move each row to the Monday it covers, 09:00 UTC.
UPDATE commentary c
SET published_at = (w.covered_week + time '09:00') AT TIME ZONE 'UTC'
FROM pulse_weeks w
WHERE w.id = c.id
  AND w.published_at >= '2026-12-01' AND w.published_at < '2026-12-02'
  AND w.covered_week < w.published_week;
ROLLBACK;  -- change to COMMIT to keep the changes
