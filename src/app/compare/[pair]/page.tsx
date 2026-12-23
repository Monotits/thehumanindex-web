import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { KeyFacts, longDateUTC, ordinal, type Fact } from '@/components/geo/KeyFacts';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { PageViewBeacon } from '@/components/PageViewBeacon';
import { CiteBox } from '@/components/cite/CiteBox';
import { CompareHistoryChart, type ComparePoint } from '@/components/compare/CompareHistoryChart';
import { SERIES } from '@/components/compare/series';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { ShareButton } from '@/components/ui/ShareButton';
import { StressBand } from '@/components/ui/StressBand';
import { adapterMeta } from '@/lib/indicators/adapterRegistry';
import { describeContributor, liveTone, LIVE_TONE_LABEL, LIVE_TONE_TEXT_CLASS, topDriver } from '@/lib/live/present';
import {
  bandLabel, biggestGaps, compareIndicators, gapSentence, isUnscored, round1, verdictFor,
  type IndicatorComparison,
} from '@/lib/compare/derive';
import { loadOverview, loadPair, type CompareCountry, type CompareIndicator, type CompareValue } from '@/lib/compare/load';
import { allPairSlugs, fallbackName, nearestRanked, pairSlug, parsePair } from '@/lib/compare/pairs';
import { changeWords, signed } from '@/lib/history/profile';
import { formatRaw } from '@/lib/share/rankings';
import { bandFor, META_INDEXES, META_LABELS, META_WEIGHT } from '@/lib/ui/tokens';

export const revalidate = 86400; // daily: data changes once a day; crons revalidate on demand

// Slugs come from the static country list. If the database cannot be reached
// from the build, prerender nothing: pages are then rendered on first hit (like
// /country/[code]) instead of failing the build or caching 300 empty pages.
export async function generateStaticParams() {
  if (!(await loadOverview().catch(() => null))) return [];
  const { DEFAULT_COUNTRY_CODES } = await import('@/lib/live/pipeline');
  return allPairSlugs(DEFAULT_COUNTRY_CODES).map(pair => ({ pair }));
}

type Params = { params: Promise<{ pair: string }> };

const linkCls = 'underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const pair = parsePair((await params).pair);
  if (!pair?.canonical) return {}; // the page redirects or 404s
  const data = await loadPair(pair.a, pair.b);
  if (data === 'unknown') return {};
  const nameA = data?.a.name ?? fallbackName(pair.a), nameB = data?.b.name ?? fallbackName(pair.b);
  const verdict = data ? verdictFor(data.a, data.b) : null;
  const url = `https://thehumanindex.org/compare/${pair.slug}`;
  const title = `${nameA} vs ${nameB}: stress index compared, ${new Date().getUTCFullYear()}`;
  const description = verdict
    ? `${verdict.sentence} Side-by-side domains, indicators and sources.`
    : `${nameA} and ${nameB} side by side: composite stress score, five domains and every indicator, each value sourced.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    // Without data there is nothing to index.
    ...(verdict ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description, url, type: 'website', siteName: 'The Human Index' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function ComparePairPage({ params }: Params) {
  const pair = parsePair((await params).pair);
  if (!pair) notFound();
  if (!pair.canonical) {
    // Only redirect to pages that exist.
    const overview = await loadOverview();
    if (overview && ![pair.a, pair.b].every(c => overview.countries.some(x => x.code === c))) notFound();
    permanentRedirect(`/compare/${pair.slug}`);
  }
  const data = await loadPair(pair.a, pair.b);
  if (data === 'unknown') notFound();
  if (!data) {
    return (
      <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-serif text-4xl font-semibold">{fallbackName(pair.a)} vs {fallbackName(pair.b)}</h1>
        <p className="mt-5 text-foreground-muted">No data available for this comparison right now.</p>
      </div>
    );
  }

  const { a, b, indicators, overview } = data;
  const { ranked, asOf } = overview;
  const sides = [a, b] as const;
  const verdict = verdictFor(a, b);
  const rows = compareIndicators(indicators, a, b);
  const gaps = biggestGaps(rows);
  const compared = rows.filter(r => r.diff !== null);
  const higherA = compared.filter(r => r.diff! > 0).length;
  const higherB = compared.filter(r => r.diff! < 0).length;
  const url = `https://thehumanindex.org/compare/${pair.slug}`;
  const title = `${a.name} vs ${b.name}`;

  // ── Historical overlay: change against each country's own value in the first year both have.
  // Structural levels are not comparable between countries, so they are never put side by side. ──
  const histA = new Map(a.history.map(h => [h.year, h.composite])), histB = new Map(b.history.map(h => [h.year, h.composite]));
  const years = [...new Set([...histA.keys(), ...histB.keys()])].sort((x, y) => x - y);
  const base = years.find(y => typeof histA.get(y) === 'number' && typeof histB.get(y) === 'number');
  const since = (h: Map<number, number | null>, year: number) => {
    const v = h.get(year) ?? null;
    return v === null || base === undefined ? null : round1(v - h.get(base)!);
  };
  const points: ComparePoint[] = years.filter(y => base !== undefined && y >= base)
    .map(year => ({ year, a: since(histA, year), b: since(histB, year) }))
    .filter(p => p.a !== null || p.b !== null);
  const both = points.filter(p => p.a !== null && p.b !== null);
  const hFirst = both[0], hLast = both[both.length - 1];
  const showHistory = both.length >= 5;
  const histRows = both.filter((p, i) => i === 0 || i === both.length - 1 || p.year % 5 === 0);

  // ── Related: each country against its closest neighbours in the ranking ──
  const related = sides.flatMap((c, i) => nearestRanked(ranked, c.code, 2, [sides[1 - i].code]).map(n => ({ c, n })))
    .filter((r, i, all) => all.findIndex(o => pairSlug(o.c.code, o.n.code) === pairSlug(r.c.code, r.n.code)) === i);

  // ── Key facts (answer-first; same numbers as the tables) ──
  const facts: Fact[] = [];
  if (verdict && a.rank && b.rank) {
    facts.push({
      q: `Which country is more stressed, ${a.name} or ${b.name}?`,
      a: `As of ${longDateUTC(asOf)}, ${verdict.higher
        ? `${verdict.higher.name}, by ${verdict.gap.toFixed(1)} points on The Human Index composite`
        : 'neither: both have the same composite on The Human Index'}. ${sides.map(c => `${c.name} scores ${c.composite!.toFixed(1)}/100 (${bandLabel(c.composite)} band, ${ordinal(c.rank!)} most stressed of ${ranked.length})`).join('; ')}.`,
    });
  }
  const metaRows = META_INDEXES.map(m => {
    const va = a.meta[m] ?? null, vb = b.meta[m] ?? null;
    return { m, va, vb, diff: va !== null && vb !== null ? round1(va) - round1(vb) : null };
  });
  const widest = metaRows.filter(r => r.diff !== null).sort((x, y) => Math.abs(y.diff!) - Math.abs(x.diff!))[0];
  if (widest && Math.abs(widest.diff!) >= 0.05) {
    facts.push({
      q: `In which domain do ${a.name} and ${b.name} differ most?`,
      a: `${META_LABELS[widest.m]} stress: ${a.name} ${widest.va!.toFixed(1)}/100 vs ${b.name} ${widest.vb!.toFixed(1)}/100, a gap of ${Math.abs(widest.diff!).toFixed(1)} points.${verdict?.mainMeta && verdict.mainMeta !== widest.m
        ? ` Once domains are weighted, ${META_LABELS[verdict.mainMeta].toLowerCase()} adds the most to ${verdict.higher!.name}'s higher composite.`
        : ''}`,
    });
  }
  if (gaps[0]) {
    facts.push({
      q: `What is the biggest single difference between ${a.name} and ${b.name}?`,
      a: `${gaps[0].indicator.name}: ${gapSentence(gaps[0], a, b)}. Of the ${compared.length} indicators scored for both countries, ${a.name} shows more stress on ${higherA} and ${b.name} on ${higherB}.`,
    });
  }
  const liveSides = sides.map(c => ({ c, score: c.live ? Number(c.live.live_score_7d ?? c.live.live_score) : null }));
  if (liveSides.every(l => l.score !== null)) {
    facts.push({
      q: `Is pressure rising in ${a.name} or ${b.name} right now?`,
      a: `The Live layer compares each country with its own recent history (50 = normal): ${liveSides.map(l => `${l.c.name} reads ${l.score!.toFixed(0)} (${LIVE_TONE_LABEL[liveTone(l.score)!].toLowerCase()})`).join(', ')}. Live readings are not comparable as levels between countries.`,
    });
  }

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Compare', url: 'https://thehumanindex.org/compare' },
          { name: title, url },
        ]}
      />
      <PageViewBeacon event="compare_viewed" properties={{ pair: pair.slug }} />

      {/* ── HEADER ── */}
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <Link href="/compare" className="text-xs uppercase tracking-wider text-foreground-muted font-medium hover:text-foreground transition-colors">
            ← All comparisons
          </Link>
          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-tight tracking-tight text-balance">
              {a.name} vs {b.name}
            </h1>
            <ShareButton url={`/compare/${pair.slug}`} title={`${title} — The Human Index`} text={verdict?.sentence ?? title} surface="compare" variant="full" />
          </div>
          {verdict && (
            <p className="mt-5 text-lg sm:text-xl text-pretty max-w-3xl leading-relaxed">{verdict.sentence}</p>
          )}
          <p className="mt-2 text-sm text-foreground-muted">
            Composite stress score, 0–100, higher = more stress{asOf && <> · as of {longDateUTC(asOf)}</>}
          </p>

          <div className="mt-10 grid sm:grid-cols-2 gap-4 max-w-3xl">
            {sides.map((c, i) => {
              const band = bandFor(c.composite);
              return (
                <div key={c.code} className="rounded-lg border border-border bg-background p-5">
                  <div className="flex items-center gap-2 text-lg font-medium">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${SERIES[i].bg}`} aria-hidden="true" />
                    <span aria-hidden="true">{c.flag}</span>
                    <Link href={`/country/${c.code.toLowerCase()}`} className="hover:underline underline-offset-2">{c.name}</Link>
                  </div>
                  <div className="mt-3 flex flex-wrap items-baseline gap-3">
                    <span className="font-mono tabular-nums text-5xl font-semibold">{c.composite?.toFixed(1) ?? '—'}</span>
                    {band && <StressBand band={band} score={null} showScore={false} variant="pill" />}
                  </div>
                  {c.rank && (
                    <p className="mt-2 text-sm text-foreground-muted">{ordinal(c.rank)} most stressed of {ranked.length} countries</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <KeyFacts facts={facts} title={`${title} at a glance`} />

      {/* ── DOMAINS ── */}
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Stress by domain</h2>
        <p className="text-foreground-muted max-w-2xl mb-8">
          The composite is the weighted average of five domains, each scored 0–100 (higher = more stress).
        </p>
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="text-left py-3 pr-3 font-medium">Domain</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">Weight</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">{a.name}</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">{b.name}</th>
                <th scope="col" className="py-3 px-3 font-medium text-left w-1/3">Side by side</th>
                <th scope="col" className="text-left py-3 pr-3 font-medium">More stress</th>
              </tr>
            </thead>
            <tbody>
              {metaRows.map(({ m, va, vb, diff }) => (
                <tr key={m} className="border-b border-border">
                  <th scope="row" className="text-left py-3 pr-3 font-normal"><MetaCategoryBadge meta={m} variant="dot" size="sm" /></th>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums text-foreground-muted">{Math.round(META_WEIGHT[m] * 100)}%</td>
                  {[va, vb].map((v, i) => (
                    <td key={i} className="py-3 pr-3 text-right font-mono tabular-nums font-semibold">{v?.toFixed(1) ?? '—'}</td>
                  ))}
                  <td className="py-3 px-3" aria-hidden="true">
                    <div className="flex flex-col gap-0.5">
                      {[va, vb].map((v, i) => (
                        <span key={i} className="block h-2 rounded-r bg-background-alt">
                          <span className={`block h-2 rounded-r ${SERIES[i].bg}`} style={{ width: `${v ?? 0}%` }} />
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 pr-3"><Higher diff={diff} a={a} b={b} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 flex flex-wrap gap-5 text-xs text-foreground-muted">
          {sides.map((c, i) => (
            <li key={c.code} className="inline-flex items-center gap-2">
              <span className={`inline-block h-2 w-4 rounded-sm ${SERIES[i].bg}`} aria-hidden="true" />{c.name}
            </li>
          ))}
        </ul>
      </section>

      {/* ── BIGGEST GAPS ── */}
      {gaps.length > 0 && (
        <section id="gaps" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Biggest gaps</h2>
          <p className="text-foreground-muted max-w-2xl mb-6">
            The indicators where the two countries&apos; 0–100 stress scores are furthest apart.
          </p>
          <ol className="divide-y divide-border border-y border-border max-w-3xl">
            {gaps.map((r, i) => (
              <li key={r.indicator.id} className="py-4 flex gap-4">
                <span className="font-mono tabular-nums text-foreground-subtle w-5">{i + 1}</span>
                <div className="flex-1">
                  <Link href={`/indicator/${r.indicator.id}`} className="font-medium hover:underline underline-offset-2">{r.indicator.name}</Link>
                  <p className="text-sm text-foreground-muted">{gapSentence(r, a, b)}</p>
                </div>
                <div className="text-right text-sm">
                  <div className="font-mono tabular-nums font-semibold">{Math.abs(r.diff!).toFixed(1)} pts</div>
                  <div className="text-xs text-foreground-muted">more stress: {(r.diff! > 0 ? a : b).name}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ── ALL INDICATORS ── */}
      <section id="indicators" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">All {rows.length} indicators</h2>
        <p className="text-foreground-muted max-w-2xl mb-8">
          Latest published value, year and source for each country, with the 0–100 stress score it converts to.
        </p>
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="text-left py-3 pr-3 font-medium">Indicator</th>
                {sides.map(c => (
                  <ThPair key={c.code} name={c.name} />
                ))}
                <th scope="col" className="text-left py-3 pr-3 font-medium">More stress</th>
              </tr>
            </thead>
            {META_INDEXES.map(m => {
              const group = rows.filter(r => r.indicator.meta_index === m);
              return group.length > 0 && (
                <tbody key={m}>
                  <tr>
                    <th scope="rowgroup" colSpan={6} className="text-left pt-6 pb-2 font-medium border-b border-border">{META_LABELS[m]}</th>
                  </tr>
                  {group.map(r => <IndicatorRow key={r.indicator.id} r={r} a={a} b={b} />)}
                </tbody>
              );
            })}
          </table>
        </div>
        {rows.some(r => isUnscored(r.a) || isUnscored(r.b)) && (
          <p className="mt-3 text-xs text-foreground-subtle">† More than 5 years old: shown for reference, not part of the score or the comparison.</p>
        )}
      </section>

      {/* ── LIVE ── */}
      {liveSides.some(l => l.score !== null) && (
        <section id="live" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">What&apos;s changing now</h2>
          <p className="text-foreground-muted max-w-2xl mb-6">
            The Live layer measures recent momentum against each country&apos;s own history. 50 = a normal period for that
            country, so read each number on its own rather than as a ranking.
          </p>
          <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
            {liveSides.map(({ c, score }) => {
              const tone = liveTone(score);
              const driver = c.live ? topDriver(c.live.contributors) : null;
              return (
                <div key={c.code} className="rounded-lg border border-border bg-background p-5">
                  <h3 className="font-medium">{c.name}</h3>
                  <p className="mt-2 flex items-baseline gap-3">
                    <span className={`font-mono tabular-nums text-3xl font-semibold ${tone ? LIVE_TONE_TEXT_CLASS[tone] : ''}`}>{score?.toFixed(1) ?? '—'}</span>
                    <span className="text-sm text-foreground-muted">{tone ? LIVE_TONE_LABEL[tone] : 'No current Live reading'}</span>
                  </p>
                  {driver && <p className="mt-2 text-sm text-foreground-muted">Main driver: {describeContributor(driver)}</p>}
                  <Link href={`/country/${c.code.toLowerCase()}#live`} className={`mt-3 inline-block text-xs text-foreground-subtle ${linkCls}`}>Signals and sources</Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── HISTORY ── */}
      {showHistory && (
        <section id="history" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Since {hFirst.year}</h2>
          <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
            Change in each country&apos;s historical structural index since {hFirst.year}, in points against its own starting value. By{' '}
            {hLast.year}, {a.name} is {changeWords(hLast.a!)} and {b.name} {changeWords(hLast.b!)}. The index is built only from
            indicators with annual World Bank histories. Its levels are not comparable between countries, so they are not shown side by side.
          </p>
          <CompareHistoryChart data={points} nameA={a.name} nameB={b.name} />
          <table className="mt-6 text-sm border-collapse w-full max-w-xl">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="text-left py-2 pr-3 font-medium">Year</th>
                {sides.map(c => <th key={c.code} scope="col" className="text-right py-2 pr-3 font-medium">{c.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {histRows.map(p => (
                <tr key={p.year} className="border-b border-border">
                  <th scope="row" className="text-left py-2 pr-3 font-normal tabular-nums">{p.year}</th>
                  <td className="text-right py-2 pr-3 font-mono tabular-nums">{signed(p.a!)}</td>
                  <td className="text-right py-2 pr-3 font-mono tabular-nums">{signed(p.b!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-foreground-subtle">
            Source: World Bank Open Data (CC BY 4.0) · <Link href="/methodology#historical-series" className={linkCls}>how it is built</Link>
            {sides.map(c => (
              <span key={c.code}> · <a href={`/api/export?dataset=historical&country=${c.code.toLowerCase()}`} className={linkCls}>{c.name} (CSV)</a></span>
            ))}
          </p>
        </section>
      )}

      {/* ── CITE + DOWNLOAD ── */}
      <section id="cite" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <div className="grid lg:grid-cols-2 gap-8 [&>*]:min-w-0">
          <CiteBox title={`${title} — civilizational stress comparison`} url={url} accessed={asOf ?? undefined} />
          <div className="rounded-lg border border-border bg-background-alt/30 p-5">
            <h2 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">Go deeper</h2>
            <ul className="space-y-2 text-sm">
              {sides.map(c => (
                <li key={c.code}>
                  <Link href={`/country/${c.code.toLowerCase()}`} className={linkCls}>{c.name}: full country page</Link>
                  <span className="text-foreground-subtle"> · </span>
                  <a href={`/api/export?dataset=scores&country=${c.code.toLowerCase()}`} className={linkCls}>scores (CSV, CC BY-NC 4.0)</a>
                </li>
              ))}
              <li><Link href="/methodology" className={linkCls}>How scores are computed</Link></li>
            </ul>
            {related.length > 0 && (
              <>
                <h2 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mt-6 mb-3">Related comparisons</h2>
                <ul className="space-y-2 text-sm">
                  {related.map(({ c, n }) => (
                    <li key={`${c.code}-${n.code}`}>
                      <Link href={`/compare/${pairSlug(c.code, n.code)}`} className={linkCls}>{c.name} vs {n.name}</Link>
                      <span className="text-foreground-subtle"> · close in the ranking</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

// ── Table pieces ───────────────────────────────────────────────────

function ThPair({ name }: { name: string }) {
  return (
    <>
      <th scope="col" className="text-right py-3 pr-3 font-medium">{name}</th>
      <th scope="col" className="text-right py-3 pr-3 font-medium"><span className="sr-only">{name} </span>Stress</th>
    </>
  );
}

function Higher({ diff, a, b }: { diff: number | null; a: CompareCountry; b: CompareCountry }) {
  if (diff === null) return <span className="text-foreground-subtle">—</span>;
  if (Math.abs(diff) < 0.05) return <span className="text-foreground-muted">Level</span>;
  const i = diff > 0 ? 0 : 1;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`inline-block h-2 w-2 rounded-full ${SERIES[i].bg}`} aria-hidden="true" />
      {(i === 0 ? a : b).name} <span className="font-mono tabular-nums text-xs text-foreground-muted">+{Math.abs(diff).toFixed(1)}</span>
    </span>
  );
}

function IndicatorRow({ r, a, b }: { r: IndicatorComparison; a: CompareCountry; b: CompareCountry }) {
  return (
    <tr className="border-b border-border align-top">
      <th scope="row" className="text-left py-3 pr-3 font-normal">
        <Link href={`/indicator/${r.indicator.id}`} className="font-medium hover:underline underline-offset-2">{r.indicator.name}</Link>
        {r.indicator.unit && <div className="text-xs text-foreground-subtle">{r.indicator.unit}</div>}
      </th>
      <ValueCells v={r.a} indicator={r.indicator} />
      <ValueCells v={r.b} indicator={r.indicator} />
      <td className="py-3 pr-3"><Higher diff={r.diff} a={a} b={b} /></td>
    </tr>
  );
}

function ValueCells({ v, indicator }: { v: CompareValue | null; indicator: CompareIndicator }) {
  if (!v || v.raw_value === null) {
    return (
      <>
        <td className="py-3 pr-3 text-right text-foreground-subtle">no data</td>
        <td className="py-3 pr-3 text-right text-foreground-subtle">—</td>
      </>
    );
  }
  // Attribute the value to the source it came from; the catalog is the fallback.
  const adapter = adapterMeta(v.primary_adapter);
  const source = adapter?.displayName ?? indicator.source_org;
  const href = adapter?.displayName ? adapter.url : indicator.source_url;
  return (
    <>
      <td className="py-3 pr-3 text-right">
        <div className="font-mono tabular-nums">{formatRaw(v.raw_value, indicator.unit?.startsWith('%') ? '%' : null)}</div>
        <div className="text-xs text-foreground-subtle">
          {v.reference_date.slice(0, 4)}{source && <> · {href ? <a href={href} target="_blank" rel="noopener noreferrer" className={linkCls}>{source}</a> : source}</>}
        </div>
      </td>
      <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold">
        {v.normalized_value?.toFixed(1) ?? '—'}{isUnscored(v) && <span className="text-foreground-subtle">†</span>}
      </td>
    </>
  );
}
