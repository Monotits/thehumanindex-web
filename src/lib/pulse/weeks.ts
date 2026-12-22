/**
 * Which week does a Pulse cover?
 *
 * `published_at` is the moment the row was published, not the week it is
 * about: briefings for weeks 47-49 were all published on Dec 1, 2026. The row
 * has no week column, but the slug nearly always carries one, either as an ISO
 * week ("...-2026-w47") or as the draft date ("...-2026-11-20").
 *
 * Import-free so scripts/regression-check.cjs can run it.
 */

export interface PulseLike {
  slug: string;
  country_code?: string | null;
  published_at: string;
}

const DAY = 86_400_000;

/** Monday (UTC) of the week containing the timestamp, in ms. */
function mondayOf(ms: number): number {
  const d = new Date(ms);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return midnight - ((d.getUTCDay() + 6) % 7) * DAY;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Monday (YYYY-MM-DD) of the covered week, or null when the slug carries none.
 * A slug week later than the publication week is a drafting slip (a briefing
 * cannot cover a week that has not started), so it is capped there.
 */
export function coveredWeek(p: PulseLike): string | null {
  let monday: number | null = null;
  const week = /(\d{4})-w(\d{1,2})(?!\d)/i.exec(p.slug);
  const date = /(\d{4}-\d{2}-\d{2})(?!\d)/.exec(p.slug);
  if (week) {
    // Jan 4 is always in ISO week 1.
    monday = mondayOf(Date.UTC(Number(week[1]), 0, 4)) + (Number(week[2]) - 1) * 7 * DAY;
  } else if (date) {
    const t = Date.parse(`${date[1]}T00:00:00Z`);
    if (Number.isFinite(t)) monday = mondayOf(t);
  }
  if (monday === null) return null;
  const published = Date.parse(p.published_at);
  return iso(Number.isFinite(published) ? Math.min(monday, mondayOf(published)) : monday);
}

/** Date to sort and group by: covered week, else publication day. */
export function pulseSortDate(p: PulseLike): string {
  return coveredWeek(p) ?? p.published_at.slice(0, 10);
}

/** "Week of Nov 16, 2026", or the publication day when the week is unknown. */
export function pulseDateLabel(p: PulseLike): string {
  const label = new Date(`${pulseSortDate(p)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  return coveredWeek(p) ? `Week of ${label}` : label;
}

/**
 * Newest covered week first, one entry per country and covered week (the most
 * recently published one wins). Rows with no week in the slug are never
 * dropped: we cannot tell whether they duplicate anything.
 */
export function dedupePulses<T extends PulseLike>(rows: T[]): T[] {
  const newestFirst = [...rows].sort((a, b) => b.published_at.localeCompare(a.published_at));
  const seen = new Set<string>();
  return newestFirst
    .filter(p => {
      const week = coveredWeek(p);
      if (!week) return true;
      const key = `${p.country_code ?? ''}|${week}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => pulseSortDate(b).localeCompare(pulseSortDate(a)));
}
