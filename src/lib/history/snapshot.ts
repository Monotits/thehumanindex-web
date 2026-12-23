/**
 * Which countries have a published structural index, and the last year it is
 * published for. Pure (no I/O, relative imports only, so
 * scripts/regression-check.cjs and the offline script can run it).
 *
 * Deliberately carries no scores: the structural index is a per-country time
 * series, its levels are not comparable between countries (see
 * /methodology#structural-coverage), so nothing may sort by them.
 */

import { passesCoverage, type MetaCoverage } from './coverage';
import type { HistoricalPoint } from './present';
import { economyFor, isFullIndexCountry, type Economy } from './universe';

export interface StructuralRow extends Economy {
  /** Also has the full composite. */
  full: boolean;
}

export interface StructuralSnapshot {
  year: number;
  /** All published countries, alphabetical. */
  rows: StructuralRow[];
  /** rows.length: "N countries with the structural index" (the full-index ones included). */
  count: number;
}

export interface ScoreRow { country_code: string; year: number; composite: number | string | null; meta: MetaCoverage }

export function buildSnapshot(raw: ScoreRow[]): StructuralSnapshot | null {
  const ok = raw.filter(r => r.composite !== null && passesCoverage(r.meta) && economyFor(r.country_code));
  const latest = (full: boolean) => Math.max(0, ...ok.filter(r => isFullIndexCountry(r.country_code) === full).map(r => r.year));
  // The two groups are refreshed by different jobs: publish the last year both have.
  const year = Math.min(latest(true), latest(false));
  if (!year) return null; // structural backfill has not run yet
  const rows = ok.filter(r => r.year === year)
    .map(r => ({ ...(economyFor(r.country_code) as Economy), full: isFullIndexCountry(r.country_code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return { year, rows, count: rows.length };
}

/** Trailing run of consecutive scored years, so the chart never bridges a gap. */
export function contiguousTail(points: HistoricalPoint[], lastYear: number): HistoricalPoint[] {
  const out: HistoricalPoint[] = [];
  const by = new Map(points.map(p => [p.year, p]));
  for (let y = lastYear; ; y--) {
    const p = by.get(y);
    if (!p || p.composite === null) break;
    out.unshift(p);
  }
  return out;
}
