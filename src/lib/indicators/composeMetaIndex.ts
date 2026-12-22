/**
 * Meta-Index Composition
 *
 * Given a set of normalized indicator measurements and the indicator registry,
 * compute:
 *   - per-meta-index scores per country (5 per country)
 *   - composite scores per country (weighted average of the 5 meta-indexes)
 *   - confidence (% of indicators that actually have data)
 *
 * Output shape matches the country_composite_scores + meta_index_scores tables.
 */

import { IndicatorRegistryRow, MetaIndex, META_INDEXES } from './types';
import type { NormalizedMeasurement } from './orchestrator';

// Default composite weights across the 5 meta-indexes. Sums to 1.0.
// Technological is at HALF its base weight (0.20 → 0.10, others rescaled: base
// 0.25/0.20/0.20/0.10/0.15 ÷ 0.90) until it has at least
// TECHNOLOGICAL_FULL_WEIGHT_MIN_INDICATORS indicators. v2.3 halved it when only
// screen_time was left. v2.4 (2026-12-23) added ai_nervousness and kept the
// weight: that indicator is an online-panel opinion survey (±3.5–5 points) and
// NO, CH and AE have only screen_time. With a third sourced indicator, restore
// 0.25/0.20/0.20/0.20/0.15. Keep ui/tokens.ts in sync; check:regressions fails
// when the weights and the indicator count disagree.
export const TECHNOLOGICAL_FULL_WEIGHT_MIN_INDICATORS = 3;

export const DEFAULT_META_WEIGHTS: Record<MetaIndex, number> = {
  economic: 0.28,
  social: 0.22,
  mental: 0.22,
  technological: 0.11,
  environmental: 0.17,
};

/**
 * Stale-data policy — MUST match the freshness table on /methodology:
 *   fresh (<=2y) + aging (2-3y): full weight
 *   stale (3-5y):                half weight
 *   very stale (>5y):            excluded from the score (still displayed)
 * Future-dated values never reach this point (orchestrator drops them), but
 * are excluded here too as a second line of defence.
 */
export const STALE_WEIGHT_FACTOR = 0.5;

export function freshnessWeightFactor(referenceDate: string, now: number = Date.now()): number {
  const ts = new Date(referenceDate).getTime();
  if (!Number.isFinite(ts)) return 0;
  const ageYears = (now - ts) / (365.25 * 24 * 3600 * 1000);
  if (ageYears < -1 / 365.25) return 0;
  if (ageYears > 5) return 0;
  if (ageYears > 3) return STALE_WEIGHT_FACTOR;
  return 1;
}

export interface MetaIndexComposition {
  metaIndex: MetaIndex;
  value: number | null;       // 0-100, null when no underlying data
  weight: number;
  indicatorsCount: number;
  indicatorsWithData: number;
  rawData: {
    /** weight = effective weight (catalog weight x freshness factor). */
    contributors: {
      indicatorId: string;
      normalizedValue: number;
      weight: number;
      baseWeight?: number;
      freshnessFactor?: number;
      referenceDate?: string;
      adapterId?: string;
    }[];
    /** Had a value but was kept out of the score (very stale / future-dated). */
    excluded?: { indicatorId: string; referenceDate: string; reason: 'very_stale_or_future' }[];
  };
}

export interface CountryComposition {
  countryCode: string;
  compositeValue: number | null;  // 0-100, null when zero meta-indexes have data
  band: 'low' | 'moderate' | 'elevated' | 'high' | 'critical' | null;
  metaIndexesWithData: number;
  metaIndexesTotal: number;
  confidence: number;             // 0-1, fraction of indicators with data
  metaIndexes: MetaIndexComposition[];
}

function scoreToBand(score: number): CountryComposition['band'] {
  if (score <= 25) return 'low';
  if (score <= 45) return 'moderate';
  if (score <= 65) return 'elevated';
  if (score <= 80) return 'high';
  return 'critical';
}

export function composeCountryScores(
  measurements: NormalizedMeasurement[],
  indicators: IndicatorRegistryRow[],
  countryCodes: string[],
  metaWeights: Record<MetaIndex, number> = DEFAULT_META_WEIGHTS,
  /** Evaluation time for the stale-data policy. Historical backfills pass the end of the scored year. */
  now: number = Date.now()
): CountryComposition[] {
  // Index: indicator → meta_index + weight
  const indicatorMeta = new Map<string, { meta: MetaIndex; weight: number }>();
  for (const ind of indicators) {
    indicatorMeta.set(ind.id, { meta: ind.meta_index, weight: ind.weight_within_meta });
  }

  // Index: which indicators belong to each meta-index
  const indicatorsByMeta: Record<MetaIndex, IndicatorRegistryRow[]> = {
    economic: [], social: [], mental: [], technological: [], environmental: [],
  };
  for (const ind of indicators) {
    indicatorsByMeta[ind.meta_index].push(ind);
  }

  // Index measurements by (country, indicator)
  const byCountry = new Map<string, Map<string, NormalizedMeasurement>>();
  for (const m of measurements) {
    if (m.normalizedValue === null) continue;
    if (!byCountry.has(m.countryCode)) byCountry.set(m.countryCode, new Map());
    byCountry.get(m.countryCode)!.set(m.indicatorId, m);
  }

  const out: CountryComposition[] = [];

  for (const countryCode of countryCodes) {
    const countryMeasurements = byCountry.get(countryCode) ?? new Map();

    const metaCompositions: MetaIndexComposition[] = [];
    let totalIndicators = 0;
    let totalWithData = 0;
    let weightedSum = 0;
    let activeWeight = 0;

    for (const meta of META_INDEXES) {
      const memberIndicators = indicatorsByMeta[meta];
      totalIndicators += memberIndicators.length;

      const contributors: MetaIndexComposition['rawData']['contributors'] = [];
      const excluded: NonNullable<MetaIndexComposition['rawData']['excluded']> = [];
      let sum = 0;
      let weightSum = 0;
      let withData = 0;

      for (const ind of memberIndicators) {
        const m = countryMeasurements.get(ind.id);
        if (!m || m.normalizedValue === null) continue;
        const factor = freshnessWeightFactor(m.referenceDate, now);
        if (factor === 0) {
          excluded.push({ indicatorId: ind.id, referenceDate: m.referenceDate, reason: 'very_stale_or_future' });
          continue;
        }
        withData++;
        const w = ind.weight_within_meta * factor;
        sum += m.normalizedValue * w;
        weightSum += w;
        contributors.push({
          indicatorId: ind.id,
          normalizedValue: m.normalizedValue,
          weight: w,
          baseWeight: ind.weight_within_meta,
          freshnessFactor: factor,
          referenceDate: m.referenceDate,
          adapterId: m.adapterId,
        });
      }
      totalWithData += withData;

      const value = weightSum > 0 ? Math.round((sum / weightSum) * 10) / 10 : null;
      const composition: MetaIndexComposition = {
        metaIndex: meta,
        value,
        weight: metaWeights[meta],
        indicatorsCount: memberIndicators.length,
        indicatorsWithData: withData,
        rawData: excluded.length > 0 ? { contributors, excluded } : { contributors },
      };
      metaCompositions.push(composition);

      if (value !== null) {
        weightedSum += value * metaWeights[meta];
        activeWeight += metaWeights[meta];
      }
    }

    const metaWithData = metaCompositions.filter(m => m.value !== null).length;
    const compositeValue = activeWeight > 0
      ? Math.round((weightedSum / activeWeight) * 10) / 10
      : null;

    out.push({
      countryCode,
      compositeValue,
      band: compositeValue === null ? null : scoreToBand(compositeValue),
      metaIndexesWithData: metaWithData,
      metaIndexesTotal: 5,
      confidence: totalIndicators > 0
        ? Math.round((totalWithData / totalIndicators) * 100) / 100
        : 0,
      metaIndexes: metaCompositions,
    });
  }

  return out;
}
