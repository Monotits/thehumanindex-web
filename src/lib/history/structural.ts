/**
 * Read side of the structural index: one snapshot of the latest year for all
 * published countries (the 25 full-index countries included), and the detail
 * for a single country. Nothing here invents numbers: missing data → null,
 * and callers render nothing / notFound().
 */

import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { MetaIndex } from '@/lib/ui/tokens';
import { INDICATOR_TO_WB_CODE } from '@/lib/indicators/sources/worldBank';
import { CARRY_FORWARD_YEARS } from './annual';
import { loadHistorical, type HistoricalPoint } from './present';
import { buildSnapshot, contiguousTail, type ScoreRow, type StructuralRow, type StructuralSnapshot } from './snapshot';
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
}

export interface StructuralCountry {
  economy: Economy;
  row: StructuralRow;
  snapshot: StructuralSnapshot;
  history: HistoricalPoint[];
  inputs: StructuralInput[];
}

export const loadStructuralCountry = cache(async (code: string): Promise<StructuralCountry | null> => {
  const economy = economyFor(code);
  if (!economy) return null;
  const sb = readClient();
  const snapshot = await loadStructuralSnapshot();
  const row = snapshot?.rows.find(r => r.iso2 === economy.iso2);
  if (!sb || !snapshot || !row) return null;

  const [history, iRes, vRes] = await Promise.all([
    loadHistorical(sb, economy.iso2),
    sb.from('indicators').select('id, name, meta_index, unit, display_order').eq('active', true).order('display_order'),
    sb.from('historical_indicator_values').select('indicator_id, year, raw_value, normalized_value')
      .eq('country_code', economy.iso2)
      .gte('year', snapshot.year - CARRY_FORWARD_YEARS).lte('year', snapshot.year)
      .order('year', { ascending: true }),
  ]);
  if (iRes.error || vRes.error) return fail(`structural inputs: ${(iRes.error ?? vRes.error)!.message}`);

  // Same selection rule as composeHistory: the latest observation wins, and a
  // latest observation without a stress score is not replaced by an older one.
  const latest = new Map((vRes.data ?? []).map(v => [v.indicator_id as string, v]));
  const inputs = (iRes.data ?? []).filter(i => INDICATOR_TO_WB_CODE[i.id]).map((i): StructuralInput => {
    const v = latest.get(i.id);
    return {
      id: i.id, name: i.name, meta: i.meta_index, unit: i.unit, wbCode: INDICATOR_TO_WB_CODE[i.id],
      value: v ? Number(v.raw_value) : null,
      year: v ? v.year : null,
      stress: v && v.normalized_value !== null ? Number(v.normalized_value) : null,
      carried: !!v && v.year < snapshot.year,
    };
  });
  return { economy, row, snapshot, history: contiguousTail(history, snapshot.year), inputs };
});
