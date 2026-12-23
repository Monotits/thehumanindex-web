/**
 * Composite decomposition.
 *
 * composite = Σ_m (W_m / ΣW_active) · Σ_i (w_i / Σw_m) · n_i
 * so each indicator's contribution c_i = (W_m / ΣW_active) · (w_i / Σw_m) · n_i
 * and Σ c_i = composite exactly. Comparing c_i with the cross-country mean
 * of c_i splits "composite − average composite" into per-indicator gaps
 * that also sum exactly (an indicator a country lacks contributes 0).
 */

export interface MetaRow {
  country_code: string;
  meta_index: string;
  value: number | null;
  weight: number;
  raw_data: { contributors?: { indicatorId: string; normalizedValue: number; weight: number }[] } | null;
}

export type Contributions = Map<string, number>; // indicatorId → points of composite

export function contributionsByCountry(rows: MetaRow[]): Map<string, Contributions> {
  const byCountry = new Map<string, MetaRow[]>();
  for (const r of rows) {
    if (!byCountry.has(r.country_code)) byCountry.set(r.country_code, []);
    byCountry.get(r.country_code)!.push(r);
  }
  const out = new Map<string, Contributions>();
  for (const [cc, metas] of byCountry) {
    const active = metas.filter(m => m.value !== null && (m.raw_data?.contributors?.length ?? 0) > 0);
    const W = active.reduce((a, m) => a + Number(m.weight), 0);
    const contrib: Contributions = new Map();
    if (W > 0) {
      for (const m of active) {
        const cs = m.raw_data!.contributors!;
        const w = cs.reduce((a, c) => a + c.weight, 0);
        if (w <= 0) continue;
        for (const c of cs) {
          contrib.set(c.indicatorId, (contrib.get(c.indicatorId) ?? 0) + (Number(m.weight) / W) * (c.weight / w) * c.normalizedValue);
        }
      }
    }
    out.set(cc, contrib);
  }
  return out;
}

export interface Gap {
  indicatorId: string;
  contribution: number; // this country's points
  average: number;      // mean points across countries
  gap: number;          // contribution − average
  /** The country has no value for this indicator (its weight went to the others). */
  missing: boolean;
}

export function gapsVsAverage(all: Map<string, Contributions>, country: string): { gaps: Gap[]; total: number; avgComposite: number; composite: number } | null {
  const mine = all.get(country);
  if (!mine || all.size < 2) return null;
  const ids = new Set<string>();
  for (const c of all.values()) for (const id of c.keys()) ids.add(id);
  const n = all.size;
  const gaps: Gap[] = [];
  for (const id of ids) {
    let sum = 0;
    for (const c of all.values()) sum += c.get(id) ?? 0;
    const average = sum / n;
    const contribution = mine.get(id) ?? 0;
    gaps.push({ indicatorId: id, contribution, average, gap: contribution - average, missing: !mine.has(id) });
  }
  const composite = Array.from(mine.values()).reduce((a, b) => a + b, 0);
  let avgComposite = 0;
  for (const c of all.values()) avgComposite += Array.from(c.values()).reduce((a, b) => a + b, 0);
  avgComposite /= n;
  gaps.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  return { gaps, total: composite - avgComposite, avgComposite, composite };
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export interface DriverSplit {
  up: Gap[];
  down: Gap[];
  /** Indicators without a value for this country. */
  missing: number;
  /** Indicators not listed, `missing` included. */
  others: number;
  /** Points to one decimal; shown + rest = total. */
  shown: number;
  rest: number;
  total: number;
}

/**
 * The indicators to list and what the unlisted ones add up to. The largest
 * gaps can sum to more than the total, or to the opposite sign: the unlisted
 * ones then offset them. `total` is the published composite minus the average.
 */
export function splitDrivers(gaps: Gap[], total: number, perSide = 5): DriverSplit {
  // Missing data is not a driver: a country without a value would otherwise
  // show that indicator as "holding the score down".
  const up = gaps.filter(g => !g.missing && g.gap > 0.05).sort((a, b) => b.gap - a.gap).slice(0, perSide);
  const down = gaps.filter(g => !g.missing && g.gap < -0.05).sort((a, b) => a.gap - b.gap).slice(0, perSide);
  const shown = round1([...up, ...down].reduce((a, g) => a + g.gap, 0));
  const t = round1(total);
  return {
    up, down,
    missing: gaps.filter(g => g.missing).length,
    others: gaps.length - up.length - down.length,
    shown, rest: round1(t - shown), total: t,
  };
}

const points = (x: number) => (x === 0 ? '0.0' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`);

/** "Shown: +2.9; the remaining 19 indicators net −0.6; total +2.3 points." */
export function driversNote({ shown, rest, total, others, missing }: DriverSplit): string {
  if (others === 0) return `Shown: all indicators; total ${points(total)} points.`;
  const which = others === 1 ? 'the remaining indicator adds' : `the remaining ${others} indicators net`;
  const without = missing > 0 ? ` (${missing} without a value, counted as 0 against the average)` : '';
  return `Shown: ${points(shown)}; ${which} ${points(rest)}${without}; total ${points(total)} points.`;
}
