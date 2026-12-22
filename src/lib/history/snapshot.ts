/**
 * Pure ranking logic of the structural index (no I/O, relative imports only,
 * so scripts/regression-check.cjs and the offline script can run it).
 */

import { bandFor, type StressBand } from '../ui/tokens';
import { HSI_DOMAINS, inputsUsed, passesCoverage, type HsiDomain, type MetaCoverage } from './coverage';
import type { HistoricalPoint } from './present';
import { economyFor, FULL_INDEX_CODES, INCOME_LABELS, isFullIndexCountry, REGION_LABELS, type Economy, type IncomeId, type RegionId } from './universe';

export interface StructuralRow {
  iso2: string;
  name: string;
  region: RegionId;
  income: IncomeId;
  full: boolean;
  score: number;
  band: StressBand;
  /** 1 = most stressed; ties share a rank. */
  rank: number;
  domains: Record<HsiDomain, number | null>;
  inputs: number;
}

export interface StructuralSnapshot {
  year: number;
  /** All published countries, most stressed first. */
  rows: StructuralRow[];
  /** rows.length — "N countries with the structural index" (the full-index ones included). */
  count: number;
}

export interface ScoreRow { country_code: string; year: number; composite: number | string | null; meta: MetaCoverage }

/** Pure: turn raw rows of the last few years into the ranked snapshot. */
export function buildSnapshot(raw: ScoreRow[]): StructuralSnapshot | null {
  const ok = raw.filter(r => r.composite !== null && passesCoverage(r.meta) && economyFor(r.country_code));
  const latest = (full: boolean) => Math.max(0, ...ok.filter(r => isFullIndexCountry(r.country_code) === full).map(r => r.year));
  // The two groups are refreshed by different jobs: rank them in the last year both have.
  const year = Math.min(latest(true), latest(false));
  if (!year) return null; // structural backfill has not run yet
  const rows = ok.filter(r => r.year === year)
    .map(r => {
      const e = economyFor(r.country_code) as Economy;
      const score = Number(r.composite);
      return {
        iso2: e.iso2, name: e.name, region: e.region, income: e.income, full: FULL_INDEX_CODES.has(e.iso2),
        score, band: bandFor(score) as StressBand, rank: 0,
        domains: Object.fromEntries(HSI_DOMAINS.map(d => [d, r.meta[d]?.value ?? null])) as StructuralRow['domains'],
        inputs: inputsUsed(r.meta),
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'en'));
  rows.forEach((r, i) => { r.rank = i > 0 && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1; });
  return { year, rows, count: rows.length };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export interface PeerGroup { label: string; median: number; n: number; diff: number; href?: string }

/** Minimum group size for a median or a regional ranking page. */
export const MIN_GROUP = 5;

export function peerGroups(s: StructuralSnapshot, row: StructuralRow): PeerGroup[] {
  const make = (label: string, rows: StructuralRow[], href?: string): PeerGroup | null => {
    const m = median(rows.map(r => r.score));
    return m === null || rows.length < MIN_GROUP ? null : { label, median: m, n: rows.length, diff: row.score - m, href };
  };
  return [
    make(REGION_LABELS[row.region], s.rows.filter(r => r.region === row.region), `/countries/structural/${row.region}`),
    make(INCOME_LABELS[row.income], s.rows.filter(r => r.income === row.income)),
    make('All scored countries', s.rows, '/countries/structural'),
  ].filter((g): g is PeerGroup => g !== null);
}

export function publishedRegions(s: StructuralSnapshot): RegionId[] {
  return (Object.keys(REGION_LABELS) as RegionId[]).filter(id => s.rows.filter(r => r.region === id).length >= MIN_GROUP);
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
