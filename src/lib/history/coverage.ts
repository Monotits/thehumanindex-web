/**
 * Publication gate for the historical structural index (HSI).
 *
 * hsi-3 itself scores a country-year from whatever inputs exist (it only
 * returns null when there are none). That is fine for the 25 full-index
 * countries, which all have near-complete World Bank coverage, but would
 * publish a "score" for a territory with two series. So a country-year is
 * only published when, inside the same 5-year carry-forward window:
 *   - at least MIN_INPUTS of the 16 World Bank series have a value, AND
 *   - at least half of the series in EACH of the four domains have a value
 *     (domain weights are fixed, so a domain resting on one series out of
 *     four would carry its full weight on a sliver of evidence).
 *
 * A missing input is missing: it is left out of the average and never filled
 * with a neutral value. The same half-of-the-domain rule decides whether a
 * single domain score may be shown (domainScore); below it the site says
 * "not enough data".
 *
 * A domain score of exactly 50.0 is therefore always arithmetic. The common
 * case is social in high-fertility countries without homicide data: births
 * per woman sit at or beyond the lower bound (0), teenage births at or beyond
 * the upper one (100), and the mean of the two is 50. Pages flag inputs that
 * sit at a bound (profile.ts).
 *
 * The method (bounds, weights, carry-forward) is unchanged → still hsi-3.
 *
 * Import-free on purpose: used by pages, the cron and scripts/regression-check.
 */

export const MIN_INPUTS = 12;
export const MIN_DOMAIN_SHARE = 0.5;

export const HSI_DOMAINS = ['economic', 'social', 'mental', 'environmental'] as const;
export type HsiDomain = (typeof HSI_DOMAINS)[number];

/** World Bank series per domain (the 16 of INDICATOR_TO_WB_CODE). */
export const DOMAIN_INPUTS: Record<HsiDomain, number> = { economic: 6, social: 3, mental: 4, environmental: 3 };
export const HSI_INPUTS_TOTAL = 16;

export type MetaCoverage = Partial<Record<string, { value: number | null; with_data: number } | undefined>>;

export function passesCoverage(meta: MetaCoverage): boolean {
  let used = 0;
  for (const d of HSI_DOMAINS) {
    const n = meta[d]?.with_data ?? 0;
    if (n < DOMAIN_INPUTS[d] * MIN_DOMAIN_SHARE) return false;
    used += n;
  }
  return used >= MIN_INPUTS;
}

/** Score of one domain, or null when fewer than half of its series have a value ("not enough data"). */
export function domainScore(meta: MetaCoverage, d: HsiDomain): number | null {
  const m = meta[d];
  return m && m.value !== null && m.with_data >= DOMAIN_INPUTS[d] * MIN_DOMAIN_SHARE ? m.value : null;
}

export function inputsUsed(meta: MetaCoverage): number {
  return HSI_DOMAINS.reduce((a, d) => a + (meta[d]?.with_data ?? 0), 0);
}
