/**
 * Data for /compare: everything two country pages show, for one pair.
 *
 * Returns null only when the Supabase env is missing (local / preview builds).
 * A failed query throws, so ISR keeps serving the last good page instead of
 * caching an empty one — same rule as /country/[code].
 */

import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { anonClient, loadLatestLive, type LiveCountry } from '@/lib/live/present';
import { loadHistorical, type HistoricalPoint } from '@/lib/history/present';
import { META_INDEXES, type MetaIndex } from '@/lib/ui/tokens';
import type { RankedCountry } from './pairs';

export interface CompareIndicator {
  id: string;
  meta_index: MetaIndex;
  name: string;
  source_org: string | null;
  source_url: string | null;
  unit: string | null;
}

export interface CompareValue {
  indicator_id: string;
  raw_value: number | null;
  normalized_value: number | null;
  reference_date: string;
  primary_adapter?: string | null;
}

export interface CompareCountry {
  code: string;
  name: string;
  flag: string;
  region: string | null;
  composite: number | null;
  rank: number | null;
  meta: Partial<Record<MetaIndex, number>>;
  values: Map<string, CompareValue>;
  live: LiveCountry | null;
  history: HistoricalPoint[];
}

export interface Overview {
  countries: { code: string; name: string; flag: string; region: string | null }[];
  ranked: RankedCountry[]; // most stressed first
  asOf: string | null;
}

// `next build` prerenders every pair: share each query across pages of a
// build worker and retry blips. At runtime every regeneration reads fresh rows.
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';
const buildMemo = new Map<string, Promise<unknown>>();

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise(r => setTimeout(r, 500 * attempt));
    }
  }
}

function shared<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!BUILDING) return fn();
  if (!buildMemo.has(key)) buildMemo.set(key, withRetry(fn));
  return buildMemo.get(key) as Promise<T>;
}

function rowsOrThrow<T>(what: string, res: { data: unknown; error: { message: string } | null }): T[] {
  if (res.error) throw new Error(`compare: ${what} failed: ${res.error.message}`);
  return (res.data ?? []) as T[];
}

async function fetchOverview(sb: SupabaseClient): Promise<Overview> {
  const [cRes, compRes] = await Promise.all([
    sb.from('countries').select('code, name, region, flag_emoji').eq('active', true).order('name'),
    sb.from('v_country_latest_composite').select('country_code, score_value, computed_at'),
  ]);
  const countries = rowsOrThrow<{ code: string; name: string; region: string | null; flag_emoji: string | null }>('countries', cRes)
    .map(c => ({ code: c.code, name: c.name, region: c.region, flag: c.flag_emoji ?? '🏳️' }));
  const comps = rowsOrThrow<{ country_code: string; score_value: number; computed_at: string | null }>('composites', compRes);
  const byCode = new Map(countries.map(c => [c.code, c]));
  const ranked = comps
    .filter(r => byCode.has(r.country_code))
    .map(r => ({ ...byCode.get(r.country_code)!, score: Number(r.score_value) }))
    .sort((x, y) => y.score - x.score);
  const asOf = comps.map(r => r.computed_at).filter((d): d is string => !!d).sort().pop() ?? null;
  return { countries, ranked, asOf };
}

/** Active countries + composite ranking; null without env. */
export const loadOverview = cache(async (): Promise<Overview | null> => {
  const sb = await anonClient();
  return sb ? shared('overview', () => fetchOverview(sb)) : null;
});

export interface MetaScoreRow { country_code: string; meta_index: MetaIndex; value: number | null }

const fetchMetaScores = (sb: SupabaseClient) => shared('metas', async () => rowsOrThrow<MetaScoreRow>(
  'meta-indexes', await sb.from('v_country_latest_meta_indexes').select('country_code, meta_index, value')));

/** Latest domain scores of every country; null without env. */
export const loadMetaScores = cache(async (): Promise<MetaScoreRow[] | null> => {
  const sb = await anonClient();
  return sb ? fetchMetaScores(sb) : null;
});

export interface PairData {
  a: CompareCountry;
  b: CompareCountry;
  indicators: CompareIndicator[];
  overview: Overview;
}

/** 'unknown' when either code is not an active country. */
export const loadPair = cache(async (codeA: string, codeB: string): Promise<PairData | 'unknown' | null> => {
  const sb = await anonClient();
  const overview = await loadOverview();
  if (!sb || !overview) return null;
  if (![codeA, codeB].every(c => overview.countries.some(x => x.code === c))) return 'unknown';

  const [metas, indicators, live] = await Promise.all([
    fetchMetaScores(sb),
    shared('indicators', async () => rowsOrThrow<CompareIndicator>(
      'indicators', await sb.from('indicators').select('id, meta_index, name, source_org, source_url, unit').eq('active', true).order('display_order', { ascending: true }))),
    shared('live', () => loadLatestLive(sb)),
  ]);

  const build = async (code: string): Promise<CompareCountry> => {
    const [values, history] = await Promise.all([
      shared(`values:${code}`, async () => rowsOrThrow<CompareValue>(
        'indicator values', await sb.from('v_country_latest_indicators').select('*').eq('country_code', code))),
      shared(`history:${code}`, () => loadHistorical(sb, code)),
    ]);
    const info = overview.countries.find(c => c.code === code)!;
    const i = overview.ranked.findIndex(r => r.code === code);
    const meta: Partial<Record<MetaIndex, number>> = {};
    for (const m of metas) {
      if (m.country_code === code && m.value !== null && META_INDEXES.includes(m.meta_index)) meta[m.meta_index] = Number(m.value);
    }
    return {
      ...info,
      composite: i >= 0 ? overview.ranked[i].score : null,
      rank: i >= 0 ? i + 1 : null,
      meta,
      values: new Map(values.map(v => [v.indicator_id, {
        ...v,
        raw_value: v.raw_value === null ? null : Number(v.raw_value),
        normalized_value: v.normalized_value === null ? null : Number(v.normalized_value),
      }])),
      live: live.get(code) ?? null,
      history,
    };
  };
  const [a, b] = await Promise.all([build(codeA), build(codeB)]);
  return { a, b, indicators, overview };
});
