/**
 * Within-country reading of the structural index: change over time, what the
 * change rests on, and which inputs sit at the edge of the 0-100 scale.
 * Pure (relative imports only) so scripts/regression-check.cjs can run it.
 * Nothing here takes more than one country.
 */

import type { IndicatorRegistryRow } from '../indicators/types';
import { COUNTRY_COUNT } from '../siteFacts';
import { CARRY_FORWARD_YEARS, composeHistory, type HistoricalObservation } from './annual';
import { domainScore, HSI_DOMAINS, type HsiDomain } from './coverage';
import type { HistoricalPoint } from './present';

/** Standing note wherever a structural level is shown. */
export const LEVEL_NOTE =
  `Levels are not comparable between countries: the bounds were calibrated on the ${COUNTRY_COUNT} full-index countries. Read the change over time.`;

export type Registry = Pick<IndicatorRegistryRow,
  'id' | 'meta_index' | 'weight_within_meta' | 'normalize_low' | 'normalize_high' | 'normalize_invert'>[];

const round1 = (v: number) => Math.round(v * 10) / 10 + 0; // + 0 turns -0 into 0

/** "+3.2" / "−3.2" / "0.0" */
export function signed(d: number): string {
  const r = round1(d);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}`;
}

/** "up 3.2 points" / "down 3.2 points" / "unchanged" */
export function changeWords(d: number): string {
  const r = round1(d);
  return r === 0 ? 'unchanged' : `${r > 0 ? 'up' : 'down'} ${Math.abs(r).toFixed(1)} points`;
}

/** Observation each series contributes in `year`: the carry-forward rule of composeHistory. */
export function usedInYear(obs: HistoricalObservation[], year: number): Map<string, HistoricalObservation> {
  const latest = new Map<string, HistoricalObservation>();
  for (const o of obs) {
    if (o.year <= year && o.year >= (latest.get(o.indicatorId)?.year ?? -Infinity)) latest.set(o.indicatorId, o);
  }
  for (const [id, o] of latest) {
    if (o.normalizedValue === null || year - o.year > CARRY_FORWARD_YEARS) latest.delete(id);
  }
  return latest;
}

/** Series that have a value in only one of the two years. */
export function seriesDiff(obs: HistoricalObservation[], from: number, to: number): { added: string[]; dropped: string[] } {
  const a = usedInYear(obs, from), b = usedInYear(obs, to);
  return { added: [...b.keys()].filter(id => !a.has(id)), dropped: [...a.keys()].filter(id => !b.has(id)) };
}

export interface Horizon {
  from: number;
  to: number;
  start: number;
  end: number;
  change: number;
  /** Null when the domain has too few series in either year. */
  domains: Record<HsiDomain, number | null>;
  added: string[];
  dropped: string[];
  /** Change on the series available in BOTH years; null when the set is the same or a domain would be empty. */
  same: { change: number; series: number } | null;
}

function sameSeries(obs: HistoricalObservation[], registry: Registry, from: number, to: number): Horizon['same'] {
  const a = usedInYear(obs, from), b = usedInYear(obs, to);
  const ids = new Set([...a.keys()].filter(id => b.has(id)));
  const reg = registry.filter(i => ids.has(i.id)) as IndicatorRegistryRow[];
  const sub = obs.filter(o => ids.has(o.indicatorId));
  const score = (y: number) => {
    const [s] = composeHistory(sub, reg, ['_'], y, y);
    return s && HSI_DOMAINS.every(d => (s.meta[d]?.value ?? null) !== null) ? s.composite : null;
  };
  const s = score(from), e = score(to);
  return s === null || e === null ? null : { change: round1(e - s), series: ids.size };
}

/**
 * Change up to the last scored year since the first scored year (2000 when the
 * series reaches back that far), 10 years ago and 5 years ago.
 */
export function horizons(points: HistoricalPoint[], observations: HistoricalObservation[], registry: Registry): Horizon[] {
  const last = points[points.length - 1];
  if (!last) return [];
  const obs = observations.map(o => ({ ...o, countryCode: '_' }));
  const years = [...new Set([points[0].year, last.year - 10, last.year - 5])].filter(y => y < last.year).sort((a, b) => a - b);
  return years.flatMap((from): Horizon[] => {
    const p = points.find(x => x.year === from);
    if (!p || p.composite === null || last.composite === null) return [];
    const diff = seriesDiff(obs, from, last.year);
    return [{
      from, to: last.year, start: p.composite, end: last.composite, change: round1(last.composite - p.composite),
      domains: Object.fromEntries(HSI_DOMAINS.map(d => {
        const s = domainScore(p.meta, d), e = domainScore(last.meta, d);
        return [d, s === null || e === null ? null : round1(e - s)];
      })) as Horizon['domains'],
      ...diff,
      same: diff.added.length + diff.dropped.length > 0 ? sameSeries(obs, registry, from, last.year) : null,
    }];
  });
}

/** One quotable sentence: change first, both levels as evidence. */
export function changeSentence(name: string, h: Horizon): string {
  const words = changeWords(h.change);
  return `${name}'s structural index is ${words} since ${h.from} (${h.start.toFixed(1)} in ${h.from}, ${h.end.toFixed(1)} in ${h.to}).` +
    (h.same ? ` Counting only the ${h.same.series} series available in both years, it is ${changeWords(h.same.change)}.` : '');
}

export type Bound = 'upper' | 'lower' | null;

/** Which end of the 0-100 stress scale a raw value sits at or beyond (normalizeIndicator clamps there). */
export function boundOf(raw: number, r: Pick<IndicatorRegistryRow, 'normalize_low' | 'normalize_high' | 'normalize_invert'>): Bound {
  const { normalize_low: low, normalize_high: high, normalize_invert: invert } = r;
  if (low === null || high === null) return null;
  const min = Math.min(low, high), max = Math.max(low, high);
  if (raw <= min) return invert ? 'upper' : 'lower';
  if (raw >= max) return invert ? 'lower' : 'upper';
  return null;
}

export const boundText = (b: Exclude<Bound, null>) => `at or beyond the scale's ${b} bound`;
