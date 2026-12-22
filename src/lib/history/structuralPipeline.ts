/**
 * Structural index for the countries WITHOUT the full composite.
 *
 * Same method as the 25 (composeHistory, hsi-3); only the transport differs:
 * one World Bank request per series for ALL economies instead of per-country
 * chunks. The 25 full-index countries are never written here — their rows
 * stay owned by /api/cron/history.
 *
 * Resumable: each run refreshes as many series as fit in the time budget and
 * records them in structural_refresh_state, then composes once every series
 * has been loaded. Calling it again continues where it stopped, so a slow or
 * failing World Bank day never leaves half-updated scores.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { INDICATOR_TO_WB_CODE, type WBObservation } from '../indicators/sources/worldBank';
import { normalizeIndicator, type IndicatorRegistryRow } from '../indicators/types';
import { composeHistory, historicalIndicators, HSI_METHOD_VERSION, HSI_START_YEAR, type HistoricalObservation, type HistoricalScore } from './annual';
import { passesCoverage } from './coverage';
import type { Economy } from './universe';

const PAGE = 1000;                      // Supabase row cap per request
const FRESH_MS = 20 * 864e5;            // a series is due again after 20 days (monthly cron window: 3rd–8th)
const FETCH_TIMEOUT_MS = 20_000;
const START_FETCH_BEFORE_MS = 28_000;   // 28s + 20s fetch + write < 60s function limit
const START_COMPOSE_BEFORE_MS = 25_000;
const CONCURRENCY = 3;
const SCORES_KEY = '_scores';

/** One series, all economies. Throws on any failure (never returns a silent partial). */
export async function fetchSeriesAllEconomies(
  ind: Pick<IndicatorRegistryRow, 'id' | 'normalize_low' | 'normalize_high' | 'normalize_invert'>,
  economies: Economy[],
  startYear: number,
  endYear: number,
): Promise<HistoricalObservation[]> {
  const iso2ByIso3 = new Map(economies.map(e => [e.iso3, e.iso2]));
  const known = new Set(economies.map(e => e.iso2));
  const wb = INDICATOR_TO_WB_CODE[ind.id];
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const out: HistoricalObservation[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const url = `https://api.worldbank.org/v2/country/all/indicator/${wb}?format=json&date=${startYear}:${endYear}&per_page=20000&page=${page}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'TheHumanIndex/2.0' }, cache: 'no-store', signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json) || !Array.isArray(json[1])) throw new Error('unexpected World Bank response');
    pages = Number(json[0]?.pages) || 1;
    for (const r of json[1] as (WBObservation & { country?: { id?: string } })[]) {
      // Some series leave countryiso3code blank; country.id (ISO2) is then the only key.
      const byId = r.country?.id;
      const cc = iso2ByIso3.get(r.countryiso3code) ?? (!r.countryiso3code && byId && known.has(byId) ? byId : undefined);
      const year = parseInt(r.date, 10);
      if (!cc || r.value === null || !Number.isFinite(r.value) || !Number.isFinite(year)) continue;
      out.push({ countryCode: cc, indicatorId: ind.id, year, rawValue: r.value, normalizedValue: normalizeIndicator(r.value, ind) });
    }
  }
  if (out.length === 0) throw new Error('no observations returned');
  return out;
}

/** composeHistory + publication gate: country-years below coverage keep their meta but get no score. */
export function composeStructural(
  observations: HistoricalObservation[],
  registry: IndicatorRegistryRow[],
  codes: string[],
  endYear: number,
): HistoricalScore[] {
  return composeHistory(observations, registry, codes, HSI_START_YEAR, endYear)
    .map(s => (passesCoverage(s.meta) ? s : { ...s, composite: null }));
}

async function readObservations(sb: SupabaseClient, codes: string[]): Promise<HistoricalObservation[]> {
  const head = await sb.from('historical_indicator_values').select('country_code', { count: 'exact', head: true }).in('country_code', codes);
  if (head.error) throw new Error(`historical_indicator_values: ${head.error.message}`);
  const pages = Math.ceil((head.count ?? 0) / PAGE);
  const out: HistoricalObservation[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < pages) {
      const from = next++ * PAGE;
      const { data, error } = await sb.from('historical_indicator_values')
        .select('country_code, indicator_id, year, raw_value, normalized_value')
        .in('country_code', codes)
        .order('country_code').order('indicator_id').order('year')
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`historical_indicator_values: ${error.message}`);
      for (const r of data ?? []) {
        out.push({
          countryCode: r.country_code, indicatorId: r.indicator_id, year: r.year,
          rawValue: Number(r.raw_value), normalizedValue: r.normalized_value === null ? null : Number(r.normalized_value),
        });
      }
    }
  }));
  return out;
}

async function upsertAll(sb: SupabaseClient, table: string, rows: Record<string, unknown>[], onConflict: string) {
  for (let i = 0; i < rows.length; i += PAGE) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + PAGE), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

export interface StructuralRefreshResult {
  /** true = every series loaded and scores are up to date; false = call again. */
  done: boolean;
  refreshed: string[];
  pending: string[];
  errors: string[];
  scored: null | { year: number; published: number; below_threshold: string[] };
}

export async function refreshStructural(
  sb: SupabaseClient,
  registry: IndicatorRegistryRow[],
  economies: Economy[],
  opts: { force?: boolean } = {},
): Promise<StructuralRefreshResult> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const endYear = new Date().getUTCFullYear() - 1;
  const indicators = historicalIndicators(registry);
  const codes = economies.map(e => e.iso2);

  if (opts.force) {
    const { error } = await sb.from('structural_refresh_state').delete().neq('step', '');
    if (error) throw new Error(`structural_refresh_state: ${error.message} (run migration 037)`);
  }
  const st = await sb.from('structural_refresh_state').select('step, refreshed_at');
  if (st.error) throw new Error(`structural_refresh_state: ${st.error.message} (run migration 037)`);
  const at = new Map((st.data ?? []).map(r => [r.step as string, Date.parse(r.refreshed_at as string)]));

  const due = indicators.filter(i => Date.now() - (at.get(i.id) ?? 0) > FRESH_MS);
  const refreshed: string[] = [], errors: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < due.length && elapsed() < START_FETCH_BEFORE_MS) {
      const ind = due[next++];
      try {
        const obs = await fetchSeriesAllEconomies(ind, economies, HSI_START_YEAR - 5, endYear);
        const now = new Date().toISOString();
        await upsertAll(sb, 'historical_indicator_values', obs.map(o => ({
          country_code: o.countryCode, indicator_id: o.indicatorId, year: o.year,
          raw_value: o.rawValue, normalized_value: o.normalizedValue, source: 'worldBank', fetched_at: now,
        })), 'country_code,indicator_id,year');
        await upsertAll(sb, 'structural_refresh_state', [{ step: ind.id, refreshed_at: now, rows: obs.length }], 'step');
        at.set(ind.id, Date.parse(now));
        refreshed.push(ind.id);
      } catch (e) {
        errors.push(`${ind.id}: ${(e as Error).message}`);
      }
    }
  }));

  const notAttempted = due.slice(next).map(i => i.id);
  const pending = due.filter(i => !refreshed.includes(i.id)).map(i => i.id);
  // A series that fails today keeps its stored values; only a never-loaded one blocks scoring.
  const allLoaded = indicators.every(i => at.has(i.id));
  const newest = Math.max(0, ...indicators.map(i => at.get(i.id) ?? 0));
  const scoresStale = newest > (at.get(SCORES_KEY) ?? 0);
  const canCompose = allLoaded && notAttempted.length === 0;

  let scored: StructuralRefreshResult['scored'] = null;
  if (canCompose && scoresStale && elapsed() < START_COMPOSE_BEFORE_MS) {
    const composedFrom = new Date().toISOString();
    const scores = composeStructural(await readObservations(sb, codes), registry, codes, endYear);
    await upsertAll(sb, 'historical_scores', scores.map(s => ({
      country_code: s.countryCode, year: s.year, composite: s.composite, meta: s.meta,
      indicators_used: s.indicatorsUsed, indicators_total: s.indicatorsTotal,
      method_version: HSI_METHOD_VERSION, computed_at: composedFrom,
    })), 'country_code,year');
    const last = scores.filter(s => s.year === endYear);
    scored = {
      year: endYear,
      published: last.filter(s => s.composite !== null).length,
      below_threshold: last.filter(s => s.composite === null).map(s => s.countryCode),
    };
    await upsertAll(sb, 'structural_refresh_state', [{ step: SCORES_KEY, refreshed_at: composedFrom, rows: scores.length }], 'step');
  }

  return { done: pending.length === 0 && (scored !== null || !scoresStale), refreshed, pending, errors, scored };
}
