/**
 * Read side of the structural index: the list of published countries
 * (the 25 full-index countries included, without scores: levels are not
 * comparable between countries), and the time series of a single country. Nothing here invents numbers: missing data → null,
 * and callers render nothing / notFound().
 */

import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { MetaIndex } from '@/lib/ui/tokens';
import { INDICATOR_TO_WB_CODE } from '@/lib/indicators/sources/worldBank';
import { CARRY_FORWARD_YEARS, HSI_START_YEAR, type HistoricalObservation } from './annual';
import { loadHistorical, type HistoricalPoint } from './present';
import { boundOf, horizons, usedInYear, type Bound, type Horizon } from './profile';
import { buildSnapshot, contiguousTail, type ScoreRow, type StructuralSnapshot } from './snapshot';
import { economyFor, type Economy } from './universe';

export * from './snapshot';

/**
 * Next's fetch cache survives builds (.next/cache), so a redeploy could render
 * these pages from a response cached before the backfill ran. Headers are part
 * of the cache key: this one gives every deployment its own entries.
 * On-demand revalidation (revalidatePath in the cron) works as usual.
 */
function readClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { global: { headers: { 'x-thi-deployment': process.env.VERCEL_DEPLOYMENT_ID ?? 'local' } } });
}

/**
 * A transient database error at request time must throw (ISR keeps the last
 * good page). At build time it must not break the deploy.
 */
function fail(message: string): null {
  if (process.env.NEXT_PHASE === 'phase-production-build') return null;
  throw new Error(message);
}

export const loadStructuralSnapshot = cache(async (): Promise<StructuralSnapshot | null> => {
  const sb = readClient();
  if (!sb) return null;
  // 3 years × ≤217 economies stays under the 1000-row page cap.
  const { data, error } = await sb.from('historical_scores')
    .select('country_code, year, composite, meta')
    .gte('year', new Date().getUTCFullYear() - 3)
    .not('composite', 'is', null)
    .order('year', { ascending: false }).order('country_code');
  if (error) return fail(`structural snapshot: ${error.message}`);
  return buildSnapshot((data ?? []) as ScoreRow[]);
});

export interface StructuralInput {
  id: string;
  name: string;
  meta: MetaIndex;
  unit: string | null;
  wbCode: string;
  /** Observation used for the scored year; null when nothing falls inside the carry-forward window. */
  value: number | null;
  year: number | null;
  stress: number | null;
  carried: boolean;
  /** End of the 0-100 scale the value sits at or beyond. */
  bound: Bound;
  /** First observation since 2000, when it is older than the one used. */
  first: { year: number; value: number } | null;
}

export interface StructuralCountry {
  economy: Economy;
  /** Last published year. */
  year: number;
  /** Countries with a published structural index, for the coverage line only. */
  count: number;
  /** Consecutive scored years, oldest first; the last one is `year`. Never empty. */
  history: HistoricalPoint[];
  horizons: Horizon[];
  inputs: StructuralInput[];
  /** All annual observations of this country. */
  observations: HistoricalObservation[];
}

export const loadStructuralCountry = cache(async (code: string): Promise<StructuralCountry | null> => {
  const economy = economyFor(code);
  if (!economy) return null;
  const sb = readClient();
  const snapshot = await loadStructuralSnapshot();
  if (!sb || !snapshot || !snapshot.rows.some(r => r.iso2 === economy.iso2)) return null;
  const { year } = snapshot;

  const [allYears, iRes, vRes] = await Promise.all([
    loadHistorical(sb, economy.iso2),
    sb.from('indicators').select('id, name, meta_index, unit, display_order, weight_within_meta, normalize_low, normalize_high, normalize_invert')
      .eq('active', true).order('display_order'),
    // 16 series × ~31 years stays under the 1000-row page cap.
    sb.from('historical_indicator_values').select('indicator_id, year, raw_value, normalized_value')
      .eq('country_code', economy.iso2)
      .gte('year', HSI_START_YEAR - CARRY_FORWARD_YEARS).lte('year', year)
      .order('year', { ascending: true }),
  ]);
  if (iRes.error || vRes.error) return fail(`structural inputs: ${(iRes.error ?? vRes.error)!.message}`);
  const history = contiguousTail(allYears, year);
  // loadHistorical is fail-soft; the snapshot says this country is published, so empty means a failed read.
  if (history.length === 0) return fail('structural history: no rows');

  const registry = (iRes.data ?? []).filter(i => INDICATOR_TO_WB_CODE[i.id]);
  const observations = (vRes.data ?? []).map((v): HistoricalObservation => ({
    countryCode: economy.iso2, indicatorId: v.indicator_id, year: v.year, rawValue: Number(v.raw_value),
    normalizedValue: v.normalized_value === null ? null : Number(v.normalized_value),
  }));
  const used = usedInYear(observations, year);
  const inputs = registry.map((i): StructuralInput => {
    const v = used.get(i.id);
    const first = observations.find(o => o.indicatorId === i.id && o.year >= HSI_START_YEAR);
    return {
      id: i.id, name: i.name, meta: i.meta_index, unit: i.unit, wbCode: INDICATOR_TO_WB_CODE[i.id],
      value: v?.rawValue ?? null, year: v?.year ?? null, stress: v?.normalizedValue ?? null,
      carried: !!v && v.year < year,
      bound: v ? boundOf(v.rawValue, i) : null,
      first: v && first && first.year < v.year ? { year: first.year, value: first.rawValue } : null,
    };
  });
  return { economy, year, count: snapshot.count, history, horizons: horizons(history, observations, registry), inputs, observations };
});
