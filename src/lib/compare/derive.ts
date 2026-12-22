/**
 * Deterministic readings of a country pair. Every sentence is computed from
 * the numbers the page shows (rounded the same way), so text and tables agree.
 */

import { formatRaw } from '@/lib/share/rankings';
import { bandFor, freshnessFor, META_INDEXES, META_LABELS, META_WEIGHT, type MetaIndex } from '@/lib/ui/tokens';
import type { CompareCountry, CompareIndicator, CompareValue } from './load';

export const round1 = (x: number) => Math.round(x * 10) / 10;

/** Value with its unit spelled out where formatRaw drops a long one ("1.6 births/woman"). */
export function rawPhrase(v: number, unit: string | null): string {
  const short = formatRaw(v, unit);
  const u = unit?.trim() ?? '';
  if (!u || u === 'index') return formatRaw(v, null);
  if (u.startsWith('% ')) return `${short} ${u.slice(2)}`;
  return /[^0-9.\-]/.test(short) ? short : `${short} ${u}`;
}

export interface Verdict {
  sentence: string;
  higher: CompareCountry | null; // null = level at one decimal
  lower: CompareCountry | null;
  gap: number;
  mainMeta: MetaIndex | null;
}

/** The domain that contributes most to the higher country's lead, by weighted gap. */
function mainDomain(higher: CompareCountry, lower: CompareCountry): MetaIndex | null {
  let best: { m: MetaIndex; g: number } | null = null;
  for (const m of META_INDEXES) {
    const h = higher.meta[m], l = lower.meta[m];
    if (h === undefined || l === undefined) continue;
    const g = (h - l) * META_WEIGHT[m];
    if (g > 0 && (!best || g > best.g)) best = { m, g };
  }
  return best?.m ?? null;
}

export function verdictFor(a: CompareCountry, b: CompareCountry): Verdict | null {
  if (a.composite === null || b.composite === null) return null;
  const sa = round1(a.composite), sb = round1(b.composite);
  const scores = `${a.name} scores ${sa.toFixed(1)} vs ${b.name} ${sb.toFixed(1)}`;
  if (sa === sb) return { sentence: `${scores} — the two are level.`, higher: null, lower: null, gap: 0, mainMeta: null };
  const [higher, lower] = sa > sb ? [a, b] : [b, a];
  const gap = round1(Math.abs(sa - sb));
  const mainMeta = mainDomain(higher, lower);
  const where = mainMeta ? `, mainly in the ${META_LABELS[mainMeta].toLowerCase()} domain` : '';
  return {
    sentence: `${scores} — ${higher.name} is under ${gap < 1 ? 'marginally ' : ''}more stress${where}.`,
    higher, lower, gap, mainMeta,
  };
}

export interface IndicatorComparison {
  indicator: CompareIndicator;
  a: CompareValue | null;
  b: CompareValue | null;
  /** normalized a − b; null when either side is missing or too old to be scored. */
  diff: number | null;
}

/** Shown on the page but outside the score: more than five years old. */
export const isUnscored = (v: CompareValue | null) => freshnessFor(v?.reference_date ?? null) === 'very_stale';

export function compareIndicators(indicators: CompareIndicator[], a: CompareCountry, b: CompareCountry): IndicatorComparison[] {
  return indicators.map(indicator => {
    const va = a.values.get(indicator.id) ?? null, vb = b.values.get(indicator.id) ?? null;
    const usable = va?.normalized_value != null && vb?.normalized_value != null && !isUnscored(va) && !isUnscored(vb);
    return { indicator, a: va, b: vb, diff: usable ? round1(va!.normalized_value!) - round1(vb!.normalized_value!) : null };
  });
}

export function biggestGaps(rows: IndicatorComparison[], n = 5): IndicatorComparison[] {
  return rows
    .filter(r => r.diff !== null && Math.abs(r.diff) >= 0.05 && r.a?.raw_value != null && r.b?.raw_value != null)
    .sort((x, y) => Math.abs(y.diff!) - Math.abs(x.diff!))
    .slice(0, n);
}

/** "Unemployment Rate: 5.1% in Germany (2024) vs 8.2% in Spain (2024)" */
export function gapSentence(r: IndicatorComparison, a: CompareCountry, b: CompareCountry): string {
  const side = (v: CompareValue, c: CompareCountry) => `${rawPhrase(v.raw_value!, r.indicator.unit)} in ${c.name} (${v.reference_date.slice(0, 4)})`;
  return `${side(r.a!, a)} vs ${side(r.b!, b)}`;
}

export function bandLabel(score: number | null): string {
  return bandFor(score) ?? 'n/a';
}
