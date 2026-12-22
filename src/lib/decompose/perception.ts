/**
 * Perception gap: hard-data economic stress vs what people say in surveys.
 *
 * The two are normalized against different bounds, so their raw levels are not
 * comparable. Each is therefore read as a distance from the tracked-country
 * average of the same measure, and only those distances are compared.
 * Uses the contributors recorded with each score, so it inherits the score's
 * own sourcing and staleness rules.
 */

import type { MetaRow } from './index';

export const FELT_INDICATORS = ['life_satisfaction', 'burnout', 'social_trust', 'loneliness'] as const;
const MIN_FELT = 3;          // of 4; fewer answers would make the average about one survey
export const GAP_THRESHOLD = 10; // points; inside this the two are called "in line"

export interface PerceptionGap {
  objective: number;
  felt: number;
  avgObjective: number;
  avgFelt: number;
  /** (felt − avgFelt) − (objective − avgObjective) */
  gap: number;
  used: string[]; // felt indicators available for this country
  countries: number;
}

export function perceptionGap(rows: MetaRow[], country: string): PerceptionGap | null {
  const objective = new Map<string, number>();
  const felt = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (r.meta_index === 'economic' && r.value !== null) objective.set(r.country_code, Number(r.value));
    for (const c of r.raw_data?.contributors ?? []) {
      if (!(FELT_INDICATORS as readonly string[]).includes(c.indicatorId)) continue;
      if (!felt.has(r.country_code)) felt.set(r.country_code, new Map());
      felt.get(r.country_code)!.set(c.indicatorId, Number(c.normalizedValue));
    }
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const both = [...objective.keys()].filter(cc => (felt.get(cc)?.size ?? 0) >= MIN_FELT);
  if (!both.includes(country) || both.length < 10) return null;

  // Compare like with like: average over the same survey items this country has.
  const used = FELT_INDICATORS.filter(id => felt.get(country)!.has(id));
  const itemAverages = used.map(id => mean(both.filter(cc => felt.get(cc)!.has(id)).map(cc => felt.get(cc)!.get(id)!)));
  const o = objective.get(country)!, f = mean(used.map(id => felt.get(country)!.get(id)!));
  const avgObjective = mean(both.map(cc => objective.get(cc)!)), avgFelt = mean(itemAverages);
  return { objective: o, felt: f, avgObjective, avgFelt, gap: (f - avgFelt) - (o - avgObjective), used, countries: both.length };
}

export function perceptionReading(name: string, p: PerceptionGap): string {
  const side = (v: number, avg: number) => {
    const d = v - avg;
    return Math.abs(d) < 0.05 ? 'at the average' : `${Math.abs(d).toFixed(1)} points ${d > 0 ? 'above' : 'below'} average`;
  };
  const facts = `economic stress is ${side(p.objective, p.avgObjective)} and survey-based stress is ${side(p.felt, p.avgFelt)}`;
  if (p.gap > GAP_THRESHOLD) return `People in ${name} report more strain than the economic data alone would suggest: ${facts}.`;
  if (p.gap < -GAP_THRESHOLD) return `People in ${name} report less strain than the economic data alone would suggest: ${facts}.`;
  return `In ${name}, reported strain is broadly in line with the economic data: ${facts}.`;
}
