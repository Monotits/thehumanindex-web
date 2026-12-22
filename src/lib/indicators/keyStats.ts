/**
 * Headline statistics for one indicator across countries, plus a summary
 * written from them. Pure: same rows in, same sentences out.
 */

import { rawPhrase } from '@/lib/compare/derive';

export interface StatRow { country_name: string; raw_value: number; reference_date: string }

export interface KeyStats {
  n: number;
  max: { value: number; countries: string[] };
  min: { value: number; countries: string[] };
  /** Middle value; `countries` = the middle country, or the two around the midpoint. */
  median: { value: number; countries: string[] };
  spread: number;
  oldestYear: string;
  newestYear: string;
}

export function keyStats(rows: StatRow[]): KeyStats | null {
  if (rows.length < 3) return null;
  const s = [...rows].sort((a, b) => a.raw_value - b.raw_value || a.country_name.localeCompare(b.country_name));
  const lo = s[0].raw_value, hi = s[s.length - 1].raw_value;
  const at = (v: number) => s.filter(r => r.raw_value === v).map(r => r.country_name);
  const mid = s.length % 2 ? [s[(s.length - 1) / 2]] : [s[s.length / 2 - 1], s[s.length / 2]];
  const years = rows.map(r => r.reference_date.slice(0, 4)).sort();
  return {
    n: s.length,
    max: { value: hi, countries: at(hi) },
    min: { value: lo, countries: at(lo) },
    median: { value: mid.reduce((a, r) => a + r.raw_value, 0) / mid.length, countries: mid.map(r => r.country_name) },
    spread: hi - lo,
    oldestYear: years[0],
    newestYear: years[years.length - 1],
  };
}

/** "Japan", "Japan and Italy", "Japan and 3 others" */
export function nameList(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]} and ${names.length - 1} others`;
}

/** A difference between two percentages is in percentage points. */
export function spreadPhrase(spread: number, unit: string | null): string {
  return unit?.trim().startsWith('%') ? `${spread.toFixed(1)} percentage points` : rawPhrase(spread, unit?.startsWith('0-') ? null : unit);
}

export function statsSummary(name: string, unit: string | null, source: string, s: KeyStats): string {
  const label = name.toLowerCase().replace(/\bgdp\b/g, 'GDP').replace(/\bco₂/g, 'CO₂').replace(/\bpm2\.5/g, 'PM2.5');
  const span = s.oldestYear === s.newestYear ? s.newestYear : `${s.oldestYear}–${s.newestYear}`;
  const hi = rawPhrase(s.max.value, unit), lo = rawPhrase(s.min.value, unit);
  if (s.spread === 0) return `All ${s.n} countries with data report the same ${label}: ${hi} (${source}; data years ${span}).`;
  return `Across ${s.n} countries, ${label} is highest in ${nameList(s.max.countries)} (${hi}) and lowest in ${nameList(s.min.countries)} (${lo}). ` +
    `The median is ${rawPhrase(s.median.value, unit)}, and the gap between the two ends is ${spreadPhrase(s.spread, unit)}. ` +
    `Values are the latest published by ${source}, covering data years ${span}.`;
}
