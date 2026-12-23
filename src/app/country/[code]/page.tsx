import type { Metadata } from 'next';
import { KeyFacts, longDateUTC, ordinal, type Fact } from '@/components/geo/KeyFacts';
import { formatRaw } from '@/lib/share/rankings';
import { CURRENT_METHOD_VERSION, latestMethodologyChange } from '@/lib/changelog/entries';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { LivePanel } from '@/components/live/LivePanel';
import { loadLiveCountry, anonClient, liveTone, topDriver, describeContributor, LIVE_TONE_LABEL } from '@/lib/live/present';
import { AnnualHistoryChart } from '@/components/history/AnnualHistoryChart';
import { CiteBox } from '@/components/cite/CiteBox';
import { ScoreDrivers } from '@/components/decompose/ScoreDrivers';
import { contributionsByCountry, gapsVsAverage, type MetaRow } from '@/lib/decompose';
import { perceptionGap } from '@/lib/decompose/perception';
import { PerceptionGap } from '@/components/decompose/PerceptionGap';
import { seedShare } from '@/lib/seeds/editions';
import { GroupLinks } from '@/components/groups/GroupLinks';
import { CompareLinks } from '@/components/compare/CompareLinks';
import { loadHistorical, biggestJump } from '@/lib/history/present';
import { eventsFor } from '@/lib/history/events';
import { isFullIndexCountry } from '@/lib/history/universe';
import { StructuralCountryPage, structuralMetadata } from '@/components/structural/StructuralCountryPage';
import { LEVEL_NOTE } from '@/lib/history/profile';
import { adapterMeta } from '@/lib/indicators/adapterRegistry';
import { StressBand } from '@/components/ui/StressBand';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { SourceAttribution } from '@/components/ui/SourceAttribution';
import { SparklineMini } from '@/components/ui/SparklineMini';
import { CompositeLineChart, type CompositePoint } from '@/components/ui/CompositeLineChart';
import { PageViewBeacon } from '@/components/PageViewBeacon';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { ShareButton } from '@/components/ui/ShareButton';
import { CountryShareCard } from '@/components/share-card/CountryShareCard';
import { cn } from '@/lib/ui/cn';
import { afterBreak, loadCompositeHistory, pointsToDenseSeries, trendSummary, type CompositeHistoryPoint } from '@/lib/ui/history';
import {
  bandFor,
  freshnessFor,
  META_INDEXES,
  META_LABELS,
  META_WEIGHT,
  type MetaIndex,
} from '@/lib/ui/tokens';
import { getActiveLocale } from '@/lib/ui/locale';
import { dedupePulses, pulseDateLabel, pulseSortDate } from '@/lib/pulse/weeks';
import { pulseScoreNote } from '@/lib/pulse/scoreNote';
import { catalogSourceLabel } from '@/lib/ui/sourceLabel';
import { INDICATOR_COUNT } from '@/lib/siteFacts';

// ISR: content is English-only (getActiveLocale() is pinned), so nothing here
// depends on the request. Cached pages answer crawlers in ~100ms instead of 1.5-2s.
export const revalidate = 86400; // daily: data changes once a day; crons revalidate on demand

// No build-time params: each page is rendered on first hit, then cached.
export async function generateStaticParams() {
  return [];
}

// ── Types ──────────────────────────────────────────────────────────

interface CountryRow {
  code: string;
  name: string;
  region: string | null;
  flag_emoji: string | null;
}

interface IndicatorRow {
  id: string;
  meta_index: MetaIndex;
  name: string;
  description: string | null;
  source_org: string | null;
  source_url: string | null;
  unit: string | null;
  display_order: number;
}

interface IndicatorValueRow {
  country_code: string;
  indicator_id: string;
  raw_value: number | null;
  normalized_value: number | null;
  reference_date: string;
  /** Adapter whose measurement actually fed the score (migration 028+). */
  primary_adapter?: string | null;
}

interface PulsePreview {
  slug: string;
  title: string;
  body_markdown: string | null;
  published_at: string;
}

interface CountryDetailData {
  country: CountryRow | null;
  composite: number | null;
  computedAt: string | null;
  metaValues: Partial<Record<MetaIndex, number>>;
  indicators: IndicatorRow[];
  indicatorValues: Map<string, IndicatorValueRow>;
  latestPulse: PulsePreview | null;
  pulseFallbackUsed: boolean;
  compositeHistory: Array<number | null>;
  compositeHistoryPoints: CompositePoint[];
}

// ── Data loaders ───────────────────────────────────────────────────

async function loadCountryDetail(
  code: string,
  locale: string,
): Promise<CountryDetailData> {
  const empty: CountryDetailData = {
    country: null,
    composite: null,
    computedAt: null,
    metaValues: {},
    indicators: [],
    indicatorValues: new Map(),
    latestPulse: null,
    pulseFallbackUsed: false,
    compositeHistory: [],
    compositeHistoryPoints: [],
  };

  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!sbUrl || !sbKey) return empty;

  const sb = createClient(sbUrl, sbKey);
  const upper = code.toUpperCase();

  const [
    countryRes,
    compositeRes,
    metaRes,
    indicatorsRes,
    indicatorValuesRes,
  ] = await Promise.all([
    sb
      .from('countries')
      .select('code, name, region, flag_emoji')
      .eq('code', upper)
      .eq('active', true)
      .maybeSingle(),
    sb
      .from('v_country_latest_composite')
      .select('country_code, score_value, computed_at')
      .eq('country_code', upper)
      .maybeSingle(),
    sb
      .from('v_country_latest_meta_indexes')
      .select('country_code, meta_index, value')
      .eq('country_code', upper),
    sb
      .from('indicators')
      .select('id, meta_index, name, description, source_org, source_url, unit, display_order')
      .eq('active', true)
      .order('display_order', { ascending: true }),
    sb
      .from('v_country_latest_indicators')
      // '*' so primary_adapter arrives once migration 028 is applied, without
      // breaking the query before it is.
      .select('*')
      .eq('country_code', upper),
  ]);

  // A failed lookup must throw (ISR keeps serving the last good page) instead
  // of falling through to notFound() and caching a 404.
  if (countryRes.error) throw new Error(`country lookup failed: ${countryRes.error.message}`);

  const country = countryRes.data as CountryRow | null;
  if (!country) return empty;

  const composite = (compositeRes.data as { score_value: number } | null)?.score_value ?? null;
  const computedAt = (compositeRes.data as { computed_at: string } | null)?.computed_at ?? null;

  const metaValues: Partial<Record<MetaIndex, number>> = {};
  for (const row of (metaRes.data ?? []) as Array<{ meta_index: MetaIndex; value: number | null }>) {
    if (row.value !== null) metaValues[row.meta_index] = row.value;
  }

  const indicators = (indicatorsRes.data ?? []) as IndicatorRow[];
  const indicatorValues = new Map<string, IndicatorValueRow>();
  for (const row of (indicatorValuesRes.data ?? []) as IndicatorValueRow[]) {
    indicatorValues.set(row.indicator_id, row);
  }

  // Latest Pulse for this country (locale-aware). Several weeks can
  // share one publish date, so take a few and pick the newest covered week.
  let pulseRes = await sb
    .from('commentary')
    .select('slug, title, body_markdown, published_at')
    .eq('type', 'weekly_pulse')
    .eq('country_code', upper)
    .eq('locale', locale)
    .order('published_at', { ascending: false })
    .limit(12);

  let pulseFallbackUsed = false;
  if (!pulseRes.data?.length && locale !== 'en') {
    pulseFallbackUsed = true;
    pulseRes = await sb
      .from('commentary')
      .select('slug, title, body_markdown, published_at')
      .eq('type', 'weekly_pulse')
      .eq('country_code', upper)
      .eq('locale', 'en')
      .order('published_at', { ascending: false })
      .limit(12);
  }

  // Composite history (last 90 days) — used for both the hero sparkline
  // (dense series for SparklineMini) and the full line chart (sparse
  // point list with real dates for tooltip).
  const historyMap = await loadCompositeHistory([upper], 90);
  const rawPoints: CompositeHistoryPoint[] = historyMap.get(upper) ?? [];
  const compositeHistory = pointsToDenseSeries(rawPoints, 90);
  const compositeHistoryPoints: CompositePoint[] = rawPoints.map((p) => ({
    date: p.date,
    value: p.value,
  }));

  return {
    country,
    composite,
    computedAt,
    metaValues,
    indicators,
    indicatorValues,
    latestPulse: dedupePulses((pulseRes.data ?? []) as PulsePreview[])[0] ?? null,
    pulseFallbackUsed,
    compositeHistory,
    compositeHistoryPoints,
  };
}

// ── Metadata ───────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const upper = code.toUpperCase();
  if (!isFullIndexCountry(upper)) return structuralMetadata(upper);

  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let name = upper;
  let rankLine: { score: number; rank: number; n: number } | null = null;

  if (sbUrl && sbKey) {
    const sb = createClient(sbUrl, sbKey);
    const [res, comp] = await Promise.all([
      sb.from('countries').select('name').eq('code', upper).maybeSingle(),
      sb.from('v_country_latest_composite').select('country_code, score_value'),
    ]);
    if (res.data) name = (res.data as { name: string }).name;
    const list = ((comp.data ?? []) as { country_code: string; score_value: number }[]).sort((a, b) => b.score_value - a.score_value);
    const i = list.findIndex(r => r.country_code === upper);
    if (i >= 0) rankLine = { score: Number(list[i].score_value), rank: i + 1, n: list.length };
  }

  const pageUrl = `https://thehumanindex.org/country/${upper.toLowerCase()}`;
  const year = new Date().getUTCFullYear();
  const description = rankLine
    ? `${name} scores ${rankLine.score.toFixed(1)}/100 on The Human Index (${bandFor(rankLine.score)}), the ${ordinal(rankLine.rank)} most stressed of ${rankLine.n} countries. Breakdown across 5 domains and ${INDICATOR_COUNT} indicators, every value sourced.`
    : `Civilizational stress composite, 5-meta-index breakdown, and ${INDICATOR_COUNT}-indicator detail for ${name}. Every number sourced.`;

  return {
    title: rankLine
      ? `${name} stress score ${year}: ${rankLine.score.toFixed(1)}/100, #${rankLine.rank} of ${rankLine.n}`
      : `${name}: stress score, indicators & sources`,
    description,
    alternates: {
      canonical: pageUrl,
    },
    // openGraph tanımlanmazsa root layout'un og'si (homepage url+title)
    // olduğu gibi miras alınıyor ve canonical ile çelişiyordu.
    openGraph: {
      title: `${name} — The Human Index`,
      description,
      url: pageUrl,
      type: 'website',
      siteName: 'The Human Index',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${name} — The Human Index`,
      description,
    },
  };
}

// ── Helpers ────────────────────────────────────────────────────────

function makeExcerpt(body: string | null | undefined, maxLen = 280): string {
  if (!body) return '';
  const stripped = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_>~\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length <= maxLen) return stripped;
  return stripped.slice(0, maxLen - 3).trimEnd() + '…';
}

function formatNumber(value: number | null, unit: string | null): string {
  if (value === null || value === undefined) return '—';
  const abs = Math.abs(value);
  const decimals = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return unit ? `${formatted} ${unit}` : formatted;
}

function formatRelative(iso: string | null): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

// ── Page ───────────────────────────────────────────────────────────

export default async function CountryDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  // Countries without the full composite get the structural-index variant (or 404).
  if (!isFullIndexCountry(code)) return <StructuralCountryPage code={code} />;
  const locale = await getActiveLocale();
  const histClient = await anonClient();
  const [data, live, history] = await Promise.all([
    loadCountryDetail(code, locale),
    loadLiveCountry(code),
    histClient ? loadHistorical(histClient, code) : Promise.resolve([]),
  ]);
  const [metaAllRes, allCompRes] = histClient
    ? await Promise.all([
        histClient.from('v_country_latest_meta_indexes').select('country_code, meta_index, value, weight, raw_data'),
        histClient.from('v_country_latest_composite').select('country_code, score_value'),
      ])
    : [null, null];
  const metaAll = (metaAllRes?.data ?? []) as MetaRow[];
  const allComposites = ((allCompRes?.data ?? []) as { country_code: string; score_value: number }[])
    .map(r => ({ cc: r.country_code, v: Number(r.score_value) }))
    .sort((a, b) => b.v - a.v);
  const drivers = gapsVsAverage(contributionsByCountry(metaAll), code.toUpperCase());
  const perception = perceptionGap(metaAll, code.toUpperCase());
  const seed = seedShare(metaAll, code.toUpperCase());
  const historyPoints = history
    .filter(h => h.composite !== null)
    .map(h => ({ year: h.year, value: h.composite as number, meta: Object.fromEntries(Object.entries(h.meta).map(([k, v]) => [k, v.value])) }));
  const jump = biggestJump(history);
  const histFirst = historyPoints[0];
  const histLast = historyPoints[historyPoints.length - 1];

  if (!data.country) notFound();

  const {
    country, composite, computedAt, metaValues, indicators, indicatorValues,
    latestPulse, pulseFallbackUsed, compositeHistory, compositeHistoryPoints,
  } = data;
  const pulseNote = latestPulse ? pulseScoreNote(latestPulse.published_at, { score: composite, computedAt }) : null;
  const band = bandFor(composite);
  // Trend arrow ignores days before the latest methodology change (a method
  // change is not a change in conditions); the chart still shows them.
  const methodChange = latestMethodologyChange();
  const trend = trendSummary(afterBreak(compositeHistory, methodChange));
  const windowStart = new Date(new Date(computedAt ?? 0).getTime() - 89 * 86_400_000).toISOString().slice(0, 10);
  const trendWindow = methodChange && methodChange >= windowStart
    ? `Change since the ${new Date(`${methodChange}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} methodology update`
    : '90-day change';
  const trendDelta = Math.abs(trend.delta) < 0.05
    ? 'no change'
    : `${trend.delta > 0 ? '+' : '−'}${Math.abs(trend.delta).toFixed(1)}`;

  // ── Key facts (answer-first, quotable; generated from the published numbers) ──
  const facts: Fact[] = [];
  {
    const rank = allComposites.findIndex(r => r.cc === country.code) + 1;
    const n = allComposites.length;
    const asOf = longDateUTC(computedAt);
    if (composite !== null && rank > 0) {
      facts.push({
        q: `How stressed is ${country.name}?`,
        a: `As of ${asOf}, ${country.name} scores ${composite.toFixed(1)} out of 100 on The Human Index composite (${band ?? 'n/a'} band), the ${ordinal(rank)} most stressed of the ${n} countries tracked. The tracked-country average is ${(allComposites.reduce((a, r) => a + r.v, 0) / n).toFixed(1)}.`,
      });
    }
    const metas = (Object.entries(metaValues) as [MetaIndex, number][]).filter(([, v]) => v !== null && Number.isFinite(v)).sort((a, b) => b[1] - a[1]);
    const ind = Array.from(indicatorValues.values())
      .filter((v: IndicatorValueRow) => v.normalized_value !== null && v.raw_value !== null)
      .map((v: IndicatorValueRow) => ({ v, meta: indicators.find(i => i.id === v.indicator_id) }))
      .filter(x => x.meta)
      .sort((a, b) => (b.v.normalized_value ?? 0) - (a.v.normalized_value ?? 0))[0];
    if (metas.length >= 2) {
      const [hi, lo] = [metas[0], metas[metas.length - 1]];
      facts.push({
        q: `What drives stress in ${country.name}?`,
        a: `${country.name}'s highest-stress domain is ${META_LABELS[hi[0]].toLowerCase()} (${hi[1].toFixed(1)}/100) and its lowest is ${META_LABELS[lo[0]].toLowerCase()} (${lo[1].toFixed(1)}/100).` +
          (ind ? ` The single indicator furthest into stress is ${ind.meta!.name.toLowerCase()} at ${formatRaw(Number(ind.v.raw_value), ind.meta!.unit)} (${citeWithYear(ind.meta!.source_org ?? 'source on page', ind.v.reference_date.slice(0, 4))}).` : ''),
      });
    }
    if (live) {
      const s = Number(live.live_score_7d ?? live.live_score);
      const tone = liveTone(s);
      const d = topDriver(live.contributors);
      facts.push({
        q: `Is pressure rising in ${country.name} right now?`,
        a: `The Live layer, which compares recent unemployment, inflation, currency, job postings, geopolitical risk, policy uncertainty and disasters with ${country.name}'s own history, reads ${s.toFixed(0)} (50 = normal)${tone ? ` — ${LIVE_TONE_LABEL[tone].toLowerCase()}` : ''}.` + (d ? ` Main driver: ${describeContributor(d)}.` : ''),
      });
    }
    facts.push({
      q: `How is ${country.name}'s score calculated?`,
      a: `Up to ${INDICATOR_COUNT} indicators from sources such as the World Bank, Eurostat, OECD, IMF, IHME and Gallup are normalized to a 0–100 stress scale and averaged into five domains, weighted ${META_INDEXES.map(m => `${META_LABELS[m].toLowerCase()} ${Math.round(META_WEIGHT[m] * 100)}%`).join(', ')} (methodology v${CURRENT_METHOD_VERSION}).`,
    });
  }

  // Group indicators by meta-index
  const byMeta = new Map<MetaIndex, IndicatorRow[]>();
  for (const m of META_INDEXES) byMeta.set(m, []);
  for (const ind of indicators) {
    if (!byMeta.has(ind.meta_index)) byMeta.set(ind.meta_index, []);
    byMeta.get(ind.meta_index)!.push(ind);
  }

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Countries', url: 'https://thehumanindex.org/countries' },
          { name: country.name, url: `https://thehumanindex.org/country/${country.code.toLowerCase()}` },
        ]}
      />
      <PageViewBeacon
        event="country_viewed"
        properties={{ country_code: country.code, country_name: country.name, composite }}
      />
      {/* ── HERO ── */}
      <section className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex items-start gap-4 mb-2 text-xs uppercase tracking-wider text-foreground-muted font-medium">
            <Link href="/countries" className="hover:text-foreground transition-colors">
              ← All countries
            </Link>
            {country.region && (
              <>
                <span aria-hidden="true">·</span>
                <span>{country.region}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 mt-6">
            <div className="flex flex-wrap items-end gap-4">
              <span className="text-5xl sm:text-6xl" aria-hidden="true">
                {country.flag_emoji ?? '🏳️'}
              </span>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold leading-none tracking-tight">
                {country.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ShareButton
                url={`/country/${country.code.toLowerCase()}`}
                title={`${country.name} — civilizational stress on The Human Index`}
                text={composite !== null
                  ? `${country.name}: composite ${composite.toFixed(1)}${band ? ` (${band})` : ''} — see the 5 meta-indexes`
                  : `${country.name} on The Human Index`}
                surface="country_detail"
                variant="full"
              />
              <CountryShareCard code={country.code} name={country.name} />
            </div>
          </div>
          <GroupLinks code={country.code} />

          {composite !== null && (
            <div className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-6">
              <div>
                <div className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">
                  Composite stress
                </div>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="font-mono tabular-nums text-5xl sm:text-6xl font-semibold">
                    {composite.toFixed(1)}
                  </span>
                  {band && (
                    <StressBand band={band} score={null} showScore={false} variant="pill" size="lg" />
                  )}
                  {/* 90-day trend mini chart */}
                  {compositeHistory.filter((v) => v !== null).length >= 2 && (
                    <span className="inline-flex items-center gap-2 ml-1">
                      <SparklineMini
                        data={compositeHistory}
                        width={120}
                        height={36}
                        filled
                        showEndPoint
                        stroke={
                          trend.direction === 'up'
                            ? 'var(--band-high)'
                            : trend.direction === 'down'
                              ? 'var(--band-low)'
                              : 'var(--foreground-subtle)'
                        }
                        ariaLabel="90-day composite trend"
                      />
                      <span
                        className="text-xs font-mono tabular-nums"
                        title={`${trendWindow}: ${trendDelta}`}
                        style={{
                          color:
                            trend.direction === 'up'
                              ? 'var(--band-high)'
                              : trend.direction === 'down'
                                ? 'var(--band-low)'
                                : 'var(--foreground-subtle)',
                        }}
                      >
                        <span className="sr-only">{trendWindow}: </span>
                        <span aria-hidden="true">
                          {trend.direction === 'up' ? '▲' : trend.direction === 'down' ? '▼' : '◆'}{' '}
                        </span>
                        {trendDelta}
                      </span>
                    </span>
                  )}
                </div>
                <div className="mt-2 text-xs text-foreground-subtle">
                  {trendWindow} ·{' '}
                  {trend.direction === 'up' ? 'stress rising' : trend.direction === 'down' ? 'stress easing' : 'steady'}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">
                  Pipeline checked
                </div>
                <div className="text-base sm:text-lg text-foreground-muted">
                  {formatRelative(computedAt)}
                </div>
                <Link href="/data-sources#calendar" className="text-xs text-foreground-subtle underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">
                  when data changes
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <KeyFacts facts={facts} title={`${country.name} at a glance`} />

      {/* ── LIVE LAYER ── */}
      {live && (
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-b border-border">
          <LivePanel live={live} countryName={country.name} />
        </div>
      )}

      {/* ── COMPOSITE LINE CHART ── */}
      {compositeHistoryPoints.length >= 2 && (
        <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="mb-6 max-w-2xl">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
              Composite trend, 90 days
            </h2>
            <p className="text-foreground-muted">
              Daily-bucketed composite stress score. Dashed gridlines mark
              the band thresholds (25 / 45 / 65 / 80) — crossing one signals
              a category change.
            </p>
          </div>
          <CompositeLineChart data={compositeHistoryPoints} height={300} />
        </section>
      )}

      {/* ── HISTORICAL STRUCTURAL INDEX ── */}
      {historyPoints.length >= 5 && (
        <section id="history" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
          <div className="mb-6 max-w-2xl">
            <p className="text-xs uppercase tracking-[0.18em] text-foreground-muted font-medium mb-2">Since {histFirst.year}</p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
              {country.name}, {histFirst.year}–{histLast.year}
            </h2>
            <p className="text-foreground-muted text-pretty">
              Historical structural index: {histFirst.value.toFixed(1)} in {histFirst.year}, {histLast.value.toFixed(1)} in {histLast.year}
              {jump && <> · sharpest one-year rise {jump.from}→{jump.to} (+{jump.delta.toFixed(1)})</>}.
              Built from the {history[history.length - 1]?.indicators_used ?? 'World Bank'} indicators with annual World Bank histories, so it is not the same number as the composite above.
            </p>
          </div>
          <AnnualHistoryChart data={historyPoints} highlight={jump} annotations={eventsFor(country.code)} />
          <p className="mt-4 text-sm text-foreground-muted max-w-2xl text-pretty">{LEVEL_NOTE}</p>
          <p className="mt-3 text-xs text-foreground-subtle">
            Source: World Bank Open Data (CC BY 4.0) ·{' '}
            <Link href="/methodology#historical-series" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">how it is built</Link>
            {' · '}
            <a href={`/api/historical/${country.code.toLowerCase()}?indicators=1`} className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">JSON</a>
          </p>
        </section>
      )}

      {/* ── 5 META CARDS ── */}
      <section className={cn(
        "max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10",
        compositeHistoryPoints.length >= 2 && "border-t border-border"
      )}>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
          Stress by domain
        </h2>
        <p className="text-foreground-muted max-w-2xl mb-8">
          Five weighted meta-indexes. Together they constitute the composite.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {META_INDEXES.map((m) => {
            const v = metaValues[m] ?? null;
            const b = bandFor(v);
            return (
              <div key={m} className="rounded-lg border border-border bg-background p-4">
                <MetaCategoryBadge meta={m} variant="dot" size="sm" />
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl font-semibold">
                    {v !== null ? v.toFixed(1) : '—'}
                  </span>
                  {b && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: `var(--band-${b})` }}
                    >
                      {b}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-foreground-subtle tabular-nums">
                  weight {Math.round(META_WEIGHT[m] * 100)}%
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── SCORE DRIVERS ── */}
      {drivers && composite !== null && (
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
          <ScoreDrivers
            countryName={country.name}
            composite={composite}
            avgComposite={drivers.avgComposite}
            gaps={drivers.gaps}
            names={Object.fromEntries(indicators.map(i => [i.id, i.name]))}
            seed={seed}
          />
        </div>
      )}

      {/* ── PERCEPTION GAP ── */}
      {perception && (
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
          <PerceptionGap countryName={country.name} data={perception} names={Object.fromEntries(indicators.map(i => [i.id, i.name]))} />
        </div>
      )}

      {/* ── LATEST PULSE FOR COUNTRY ── */}
      {latestPulse && (
        <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
          <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Latest Pulse
            </h2>
            <Link
              href="/pulse"
              className="text-sm text-foreground-muted hover:text-foreground"
            >
              All Pulses →
            </Link>
          </div>
          <Link
            href={`/pulse/${latestPulse.slug}`}
            className="group block rounded-lg border border-border bg-background-alt/30 hover:bg-background-alt p-7 transition-colors max-w-3xl"
          >
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-foreground-subtle mb-3">
              <time dateTime={pulseSortDate(latestPulse)} className="tabular-nums font-medium text-foreground">
                {pulseDateLabel(latestPulse)}
              </time>
            </div>
            <h3 className="font-serif text-2xl font-semibold leading-snug mb-3 text-balance group-hover:underline decoration-foreground-subtle/40 underline-offset-2">
              {latestPulse.title}
            </h3>
            <p className="text-foreground-muted text-base line-clamp-3 text-pretty">
              {makeExcerpt(latestPulse.body_markdown)}
            </p>
            {pulseNote && <p className="mt-3 text-xs text-foreground-subtle text-pretty">{pulseNote}</p>}
          </Link>
        </section>
      )}

      {/* ── INDICATOR BREAKDOWN ── */}
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
          Indicators in detail
        </h2>
        <p className="text-foreground-muted max-w-2xl mb-10">
          The raw measurements feeding into each meta-index, grouped by domain.
          Click any indicator to read the underlying source.
        </p>

        <div className="space-y-12">
          {META_INDEXES.map((m) => {
            const list = byMeta.get(m) ?? [];
            if (list.length === 0) return null;
            return (
              <div key={m}>
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <div className="flex items-center gap-3">
                    <MetaCategoryBadge meta={m} variant="dot" size="md" />
                    <span className="text-xs uppercase tracking-wider text-foreground-subtle">
                      {list.length} indicator{list.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {metaValues[m] !== undefined && (
                    <div className="flex items-baseline gap-2 text-foreground-muted">
                      <span>{META_LABELS[m]} avg</span>
                      <span className="font-mono tabular-nums text-base font-semibold text-foreground">
                        {metaValues[m]!.toFixed(1)}
                      </span>
                    </div>
                  )}
                </div>
                <ul className="divide-y divide-border border-y border-border">
                  {list.map((ind) => (
                    <IndicatorRowItem
                      key={ind.id}
                      indicator={ind}
                      value={indicatorValues.get(ind.id) ?? null}
                    />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <CompareLinks code={country.code} name={country.name} />

      {/* ── CITE + DOWNLOAD ── */}
      <section id="cite" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <div className="grid lg:grid-cols-2 gap-8">
          <CiteBox
            title={`${country.name} — civilizational stress score`}
            url={`https://thehumanindex.org/country/${country.code.toLowerCase()}`}
            accessed={computedAt ?? undefined}
          />
          <div className="rounded-lg border border-border bg-background-alt/30 p-5">
            <h3 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">Download</h3>
            <ul className="space-y-2 text-sm">
              <li><a className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground" href={`/api/export?dataset=scores&country=${country.code.toLowerCase()}`}>Latest scores (CSV)</a> <span className="text-foreground-subtle">· composite, domains, Live · CC BY-NC 4.0</span></li>
              <li><a className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground" href={`/api/export?dataset=historical&country=${country.code.toLowerCase()}`}>Historical index, 2000 to present (CSV)</a> <span className="text-foreground-subtle">· annual · CC BY-NC 4.0</span></li>
              <li><a className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground" href={`/api/export?dataset=worldbank&country=${country.code.toLowerCase()}`}>World Bank inputs (CSV)</a> <span className="text-foreground-subtle">· raw annual values · World Bank, CC BY 4.0</span></li>
            </ul>
            <h3 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mt-6 mb-2">Embed</h3>
            <pre className="whitespace-pre-wrap break-all text-xs font-mono bg-background rounded-md border border-border p-3 select-all">{`<iframe src="https://thehumanindex.org/embed/country/${country.code.toLowerCase()}" width="100%" height="230" style="border:0" loading="lazy" title="${country.name} — The Human Index"></iframe>`}</pre>
            <p className="mt-1 text-xs text-foreground-subtle">Add <code>?theme=dark</code> for dark backgrounds.</p>
            <p className="mt-4 text-xs text-foreground-subtle text-pretty">
              Values from proprietary reference sources (e.g. Gallup, DataReportal) are shown on this page with links to the
              publisher but are not redistributed in bulk. <Link href="/dataset" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">All datasets</Link>
            </p>
          </div>
        </div>
      </section>

      {/* ── PERSONAL EXPOSURE CTA ── */}
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <div className="rounded-lg border border-border bg-background-alt/30 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs uppercase tracking-wider text-foreground-muted mb-2 font-medium">
              60-second assessment
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold leading-snug mb-2 text-balance">
              How exposed are you to {country.name}&apos;s stress signals?
            </h2>
            <p className="text-sm text-foreground-muted leading-relaxed">
              Four quick questions on your sector, age, and concerns — we map
              your answers to the live numbers above and rank the five domains
              by personal relevance.
            </p>
          </div>
          <Link
            href="/quiz"
            className="inline-flex items-center gap-2 rounded-md bg-accent text-accent-fg px-5 py-2.5 text-sm font-medium hover:bg-accent-hover transition-colors shrink-0"
          >
            Take the assessment →
          </Link>
        </div>
      </section>

      {/* ── TRUST FOOTER ── */}
      <section className="border-t border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-foreground-muted max-w-xl">
            Every number on this page can be traced back to its source. See{' '}
            <Link
              href={`/api/transparency/${country.code.toLowerCase()}`}
              className="underline underline-offset-2 decoration-foreground-subtle/40 hover:text-foreground"
            >
              full sourcing audit
            </Link>{' '}
            for raw values, divergence history, and source comparison.
          </p>
          <Link
            href="/methodology"
            className="text-sm text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
          >
            How composites are computed →
          </Link>
        </div>
      </section>
    </div>
  );
}

// ── Indicator row ──────────────────────────────────────────────────

function IndicatorRowItem({
  indicator,
  value,
}: {
  indicator: IndicatorRow;
  value: IndicatorValueRow | null;
}) {
  const normalized = value?.normalized_value ?? null;
  const band = bandFor(normalized);
  const freshness = freshnessFor(value?.reference_date ?? null);
  // Attribute the value to the source it actually came from. The catalog's
  // source_org is only the fallback (static seeds, or pre-028 rows).
  const adapter = adapterMeta(value?.primary_adapter);
  const sourceName = adapter?.displayName ?? catalogSourceLabel(indicator.source_org, indicator.source_url);
  const sourceHref = adapter?.displayName ? adapter.url : indicator.source_url;
  const scoreNote =
    freshness === 'very_stale'
      ? 'Shown for reference — over 5 years old, excluded from the score.'
      : freshness === 'stale'
      ? 'Counts at half weight in the score (3–5 years old).'
      : null;

  return (
    <li className="py-4 flex items-start gap-4 flex-wrap sm:flex-nowrap">
      <div className="flex-1 min-w-0">
        <h4 className="text-sm sm:text-base font-medium leading-snug">
          {indicator.name}
        </h4>
        {indicator.description && (
          <p className="text-xs sm:text-sm text-foreground-muted mt-1 line-clamp-2">
            {indicator.description}
          </p>
        )}
        {sourceName && (
          <div className="mt-2">
            <SourceAttribution
              source={sourceName}
              href={sourceHref ?? undefined}
              referenceDate={value?.reference_date ?? null}
              freshness={freshness}
              variant="inline"
            />
            {scoreNote && (
              <p className="mt-1 text-xs text-foreground-subtle">{scoreNote}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-3 sm:gap-4 sm:ml-auto sm:text-right shrink-0">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-foreground-subtle">
            Raw
          </div>
          <div className="font-mono tabular-nums text-sm text-foreground-muted whitespace-nowrap">
            {formatNumber(value?.raw_value ?? null, indicator.unit)}
          </div>
        </div>
        <div className="border-l border-border h-8 self-center" aria-hidden="true" />
        <div>
          <div className="text-[10px] uppercase tracking-wide text-foreground-subtle">
            Stress
          </div>
          <div
            className="font-mono tabular-nums text-base font-semibold whitespace-nowrap"
            style={{ color: band ? `var(--band-${band})` : undefined }}
          >
            {normalized !== null ? normalized.toFixed(0) : '—'}
          </div>
        </div>
      </div>
    </li>
  );
}

function citeWithYear(src: string, year: string): string {
  return src.includes(year) ? src : `${src}, ${year}`;
}
