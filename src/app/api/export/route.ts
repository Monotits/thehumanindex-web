/**
 * GET /api/export?dataset=<name>[&country=<iso2>][&scope=all] → CSV download.
 *
 * Datasets:
 *   scores      latest composite + meta-indexes + Live score (our derived data, CC BY-NC 4.0)
 *   historical  annual historical structural index 2000→ (derived, CC BY-NC 4.0)
 *   worldbank   underlying World Bank annual values (World Bank Open Data, CC BY 4.0)
 *
 * historical / worldbank cover the full-index countries by default; scope=all
 * adds every structural-only country, country=<iso2> works for any of them.
 *
 * Structural scores (historical, and stress_score_0_100 in worldbank) are time
 * series per country: levels are NOT comparable between countries. The files
 * say so in the X-Comparability header; adding a comment line to the CSV
 * would break parsers.
 *
 * Raw values from proprietary reference sources (Gallup, Edelman,
 * DataReportal, McKinsey, IHME, WVS, OECD Better Life…) are deliberately NOT
 * exported in bulk — only our normalised/derived scores and openly licensed
 * series are.
 */

import { anonClient } from '@/lib/live/present';
import { toCsv } from '@/lib/export/csv';
import { FULL_INDEX_CODES } from '@/lib/history/universe';

export const revalidate = 86400; // daily: data changes once a day; crons revalidate on demand
export const maxDuration = 60; // scope=all pages through ~80k rows

const META = ['economic', 'social', 'mental', 'technological', 'environmental'] as const;

// ASCII only: header value.
const PER_COUNTRY_ONLY = { 'X-Comparability': 'Time series per country. Levels are not comparable between countries; read the change over time.' };

function csvResponse(name: string, body: string | ReadableStream<Uint8Array>, license: string, extra: Record<string, string> = {}) {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
      'X-License': license,
      // Open data: let other sites and tools (archives, notebooks) fetch the CSV directly.
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'X-License, X-Comparability, Content-Disposition',
      Link: '<https://thehumanindex.org/methodology>; rel="describedby"',
      ...extra,
    },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const dataset = url.searchParams.get('dataset') ?? 'scores';
  const country = url.searchParams.get('country')?.toUpperCase() ?? null;
  if (country && !/^[A-Z]{2}$/.test(country)) return new Response('Invalid country code', { status: 400 });
  const sb = await anonClient();
  if (!sb) return new Response('Server misconfigured', { status: 500 });
  const today = new Date().toISOString().slice(0, 10);
  const scopeAll = !country && url.searchParams.get('scope') === 'all';
  const suffix = country ? `-${country.toLowerCase()}` : scopeAll ? '-all-countries' : '';

  if (dataset === 'scores') {
    let cq = sb.from('countries').select('code, name, region').eq('active', true).order('name');
    if (country) cq = cq.eq('code', country);
    const [cRes, compRes, metaRes, liveRes] = await Promise.all([
      cq,
      sb.from('v_country_latest_composite').select('country_code, score_value, band, confidence, computed_at'),
      sb.from('v_country_latest_meta_indexes').select('country_code, meta_index, value'),
      sb.from('v_country_latest_live').select('country_code, live_score, live_score_7d, signals_count, snapshot_date'),
    ]);
    if (cRes.error || compRes.error || metaRes.error) return new Response('Data unavailable', { status: 503 });
    const comp = new Map((compRes.data ?? []).map(r => [r.country_code, r]));
    const live = new Map((liveRes.data ?? []).map(r => [r.country_code, r]));
    const meta = new Map<string, Record<string, number | null>>();
    for (const m of metaRes.data ?? []) {
      const e = meta.get(m.country_code) ?? {};
      e[m.meta_index] = m.value === null ? null : Number(m.value);
      meta.set(m.country_code, e);
    }
    const rows = (cRes.data ?? []).map(c => {
      const k = comp.get(c.code), l = live.get(c.code), m = meta.get(c.code) ?? {};
      return [c.code, c.name, c.region, k?.score_value ?? null, k?.band ?? null, ...META.map(x => m[x] ?? null),
        k?.confidence ?? null, k?.computed_at?.slice(0, 10) ?? null,
        l?.live_score ?? null, l?.live_score_7d ?? null, l?.signals_count ?? null, l?.snapshot_date ?? null];
    });
    return csvResponse(`thi-scores${suffix}-${today}.csv`, toCsv(
      ['iso2', 'country', 'region', 'composite', 'band', ...META, 'data_coverage', 'composite_date',
        'live_score', 'live_score_7d', 'live_signals', 'live_date'], rows), 'CC BY-NC 4.0');
  }

  if (dataset === 'historical') {
    // Supabase caps a page at 1000 rows — page through.
    const data: { country_code: string; year: number; composite: number; meta: unknown; indicators_used: number; indicators_total: number; method_version: string }[] = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from('historical_scores').select('country_code, year, composite, meta, indicators_used, indicators_total, method_version')
        .not('composite', 'is', null) // years below the publication gate have no score
        .order('country_code').order('year').range(from, from + 999);
      if (country) q = q.eq('country_code', country);
      else if (!scopeAll) q = q.in('country_code', [...FULL_INDEX_CODES]);
      const page = await q;
      if (page.error) return new Response('Data unavailable', { status: 503 });
      data.push(...(page.data ?? []));
      if (!page.data || page.data.length < 1000) break;
    }
    const rows = data.map(r => [r.country_code, r.year, r.composite,
      ...['economic', 'social', 'mental', 'environmental'].map(m => (r.meta as Record<string, { value: number | null }>)[m]?.value ?? null),
      r.indicators_used, r.indicators_total, r.method_version]);
    return csvResponse(`thi-historical-annual${suffix}-${today}.csv`, toCsv(
      ['iso2', 'year', 'historical_index', 'economic', 'social', 'mental', 'environmental', 'indicators_used', 'indicators_total', 'method_version'], rows), 'CC BY-NC 4.0', PER_COUNTRY_ONLY);
  }

  if (dataset === 'worldbank') {
    // Streamed page by page: with scope=all the file outgrows Vercel's 4.5 MB buffered-response limit.
    const readPage = (from: number) => {
      let q = sb.from('historical_indicator_values').select('country_code, indicator_id, year, raw_value, normalized_value')
        .gte('year', 2000).order('country_code').order('indicator_id').order('year').range(from, from + 999);
      if (country) q = q.eq('country_code', country);
      else if (!scopeAll) q = q.in('country_code', [...FULL_INDEX_CODES]);
      return q;
    };
    const header = ['iso2', 'indicator_id', 'year', 'raw_value', 'stress_score_0_100'];
    const first = await readPage(0);
    if (first.error) return new Response('Data unavailable', { status: 503 });
    const enc = new TextEncoder();
    let batch = first.data ?? [], from = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const csv = toCsv(header, batch.map(r => [r.country_code, r.indicator_id, r.year, r.raw_value, r.normalized_value]));
        controller.enqueue(enc.encode(from === 0 ? csv : csv.slice(csv.indexOf('\r\n') + 2)));
        if (batch.length < 1000) return controller.close();
        from += 1000;
        const next = await readPage(from);
        // Abort the download rather than hand over a silently truncated file.
        if (next.error) return controller.error(new Error(next.error.message));
        batch = next.data ?? [];
      },
    });
    return csvResponse(`thi-worldbank-annual${suffix}-${today}.csv`, stream, 'World Bank Open Data, CC BY 4.0', PER_COUNTRY_ONLY);
  }

  return new Response('Unknown dataset. Use scores | historical | worldbank.', { status: 400 });
}
