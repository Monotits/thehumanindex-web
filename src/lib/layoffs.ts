/**
 * Layoff feed arithmetic, shared by the homepage block and /layoffs. Pure.
 *
 * Only the structured `people_affected` column is used. Null (or 0) means the
 * feed holds no figure, NOT that the company disclosed none: SEC rows arrive
 * without a headcount even when the filing states one. Copy must say
 * "no headcount figure", never "not disclosed".
 */

import { displayCompany } from './ui/company';

export const LAYOFF_WINDOW_DAYS = 30;
const DAY = 86_400_000;

export interface LayoffEvent {
  company: string;
  people_affected: number | null;
  announcement_date: string; // YYYY-MM-DD
}

export const hasSize = (l: { people_affected: number | null }): boolean => (l.people_affected ?? 0) > 0;

/** First announcement date inside the window. */
export function windowStart(now: number = Date.now()): string {
  return new Date(now - LAYOFF_WINDOW_DAYS * DAY).toISOString().slice(0, 10);
}

/** Largest known size first, then rows without a figure; newest first within each. */
export function bySizeThenDate(a: LayoffEvent, b: LayoffEvent): number {
  return (b.people_affected ?? 0) - (a.people_affected ?? 0) || b.announcement_date.localeCompare(a.announcement_date);
}

/** "Ebay Inc" and "eBay" are the same company. */
function companyKey(name: string): string {
  let s = displayCompany(name).toLowerCase().replace(/\s*\/[a-z]{2,3}\/\s*$/, '');
  for (let prev = ''; prev !== s;) {
    prev = s;
    s = s.replace(/[\s,]+(?:inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc)\.?$/, '');
  }
  return s.trim();
}

/**
 * One row per announcement: reports about the same company at most 7 days
 * apart are one event, so a figure carried by two sources is not added twice.
 * The row with a figure wins; between two figures, the newest report.
 */
export function mergeReports<T extends LayoffEvent>(rows: T[]): T[] {
  const kept: { key: string; row: T; last: number }[] = [];
  for (const row of [...rows].sort((a, b) => b.announcement_date.localeCompare(a.announcement_date))) {
    const key = companyKey(row.company), at = Date.parse(row.announcement_date);
    const same = kept.find(k => k.key === key && k.last - at <= 7 * DAY);
    if (!same) kept.push({ key, row, last: at });
    else if (!hasSize(same.row) && hasSize(row)) same.row = row;
  }
  return kept.map(k => k.row);
}

export interface LayoffTotals {
  jobs: number;
  withSize: number;
  withoutSize: number;
  total: number;
}

export function layoffTotals(events: LayoffEvent[]): LayoffTotals {
  const sized = events.filter(hasSize);
  return {
    jobs: sized.reduce((s, l) => s + (l.people_affected ?? 0), 0),
    withSize: sized.length,
    withoutSize: events.length - sized.length,
    total: events.length,
  };
}

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** "1,300 job cuts across 2 announcements; 25 more without a headcount figure" */
export function totalsSentence(t: LayoffTotals): string {
  const period = `in the last ${LAYOFF_WINDOW_DAYS} days`;
  if (t.total === 0) return `No layoff announcements ${period}.`;
  if (t.withSize === 0) {
    return t.total === 1
      ? `1 layoff announcement ${period}, without a headcount figure in our feed.`
      : `${plural(t.total, 'layoff announcement')} ${period}, none with a headcount figure in our feed.`;
  }
  const rest = t.withoutSize > 0 ? `; ${t.withoutSize.toLocaleString('en-US')} more without a headcount figure in our feed` : '';
  return `${plural(t.jobs, 'job cut')} across ${plural(t.withSize, 'announcement')} ${period}${rest}.`;
}
