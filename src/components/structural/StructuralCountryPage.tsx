/**
 * /country/[code] for countries WITHOUT the full composite: the structural
 * index variant. Every sentence is generated from the numbers on the page.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { KeyFacts, ordinal, type Fact } from '@/components/geo/KeyFacts';
import { AnnualHistoryChart } from '@/components/history/AnnualHistoryChart';
import { CiteBox } from '@/components/cite/CiteBox';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { PageViewBeacon } from '@/components/PageViewBeacon';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { ShareButton } from '@/components/ui/ShareButton';
import { StressBand } from '@/components/ui/StressBand';
import { BAND_LABELS, bandFor, META_LABELS, META_WEIGHT } from '@/lib/ui/tokens';
import { formatRaw } from '@/lib/share/rankings';
import { CARRY_FORWARD_YEARS, HSI_METHOD_VERSION } from '@/lib/history/annual';
import { DOMAIN_INPUTS, HSI_DOMAINS, HSI_INPUTS_TOTAL } from '@/lib/history/coverage';
import { eventsFor } from '@/lib/history/events';
import { biggestJump } from '@/lib/history/present';
import { loadStructuralCountry, peerGroups, publishedRegions, type PeerGroup, type StructuralCountry } from '@/lib/history/structural';
import { flagFor, FULL_INDEX_CODES, INCOME_LABELS, REGION_LABELS } from '@/lib/history/universe';
import { CoverageLine } from './CoverageLine';

const link = 'underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground';
const wrap = 'max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border';
const h2 = 'font-serif text-2xl sm:text-3xl font-semibold mb-2';

/** "GDP Growth Rate" → "GDP growth rate": lower-case for running text, acronyms and names kept. */
function inText(name: string): string {
  return name.split(' ').map(w => (/^\(?[A-Z]{2}|^Gini$/.test(w) ? w : w.toLowerCase())).join(' ');
}

/** formatRaw drops units longer than 8 characters; tables and sentences here need them. */
function longUnit(unit: string | null): string | null {
  return unit && unit.trim().length > 8 && !unit.startsWith('%') ? unit : null;
}

function versus(g: PeerGroup): string {
  const d = Math.abs(g.diff).toFixed(1);
  if (d === '0.0') return `level with the ${g.label} median (${g.median.toFixed(1)})`;
  return `${d} points ${g.diff > 0 ? 'above' : 'below'} the ${g.label} median (${g.median.toFixed(1)})`;
}

function summary({ economy, row, snapshot }: StructuralCountry): string {
  const region = peerGroups(snapshot, row)[0];
  return `${economy.name} scores ${row.score.toFixed(1)} out of 100 on the ${snapshot.year} structural index (${BAND_LABELS[row.band].toLowerCase()} band), ` +
    `ranked ${ordinal(row.rank)} of ${snapshot.count} countries with the structural index (1st = most stressed)` + (region ? `, ${versus(region)}.` : '.');
}

export async function structuralMetadata(code: string): Promise<Metadata> {
  const c = await loadStructuralCountry(code);
  if (!c) return { title: 'Country not found', robots: { index: false } };
  const { economy, row, snapshot } = c;
  const url = `https://thehumanindex.org/country/${economy.iso2.toLowerCase()}`;
  const description = `${summary(c)} Built from ${row.inputs} World Bank series${c.history.length > 1 ? `, scored since ${c.history[0].year}` : ''}.`;
  const og = `${economy.name}: structural index ${row.score.toFixed(1)}/100 — The Human Index`;
  return {
    title: `${economy.name} structural stress index ${snapshot.year}: ${row.score.toFixed(1)}/100`,
    description,
    alternates: { canonical: url },
    openGraph: { title: og, description, url, type: 'website', siteName: 'The Human Index' },
    twitter: { card: 'summary_large_image', title: og, description },
  };
}

export async function StructuralCountryPage({ code }: { code: string }) {
  const c = await loadStructuralCountry(code);
  if (!c) notFound(); // unknown code, below the coverage threshold, or no data yet
  const { economy, row, snapshot, history, inputs } = c;
  const slug = economy.iso2.toLowerCase();
  const groups = peerGroups(snapshot, row);
  const regionLinked = publishedRegions(snapshot).includes(economy.region);
  const chart = history.map(h => ({
    year: h.year, value: h.composite as number,
    meta: Object.fromEntries(Object.entries(h.meta).map(([k, v]) => [k, v.value])),
  }));
  const first = chart[0], jump = biggestJump(history);
  const missing = inputs.filter(i => i.value === null);
  const carried = inputs.filter(i => i.carried).length;

  const scored = HSI_DOMAINS.filter(d => row.domains[d] !== null).sort((a, b) => row.domains[b]! - row.domains[a]!);
  const hi = scored[0], lo = scored[scored.length - 1];
  const worst = [...inputs].filter(i => i.stress !== null).sort((a, b) => b.stress! - a.stress!)[0];
  const facts: Fact[] = [
    { q: `How stressed is ${economy.name}?`, a: summary(c) },
    {
      q: `What drives ${economy.name}'s structural score?`,
      a: `The highest of its four domains is ${META_LABELS[hi].toLowerCase()} (${row.domains[hi]!.toFixed(1)}/100) and the lowest is ${META_LABELS[lo].toLowerCase()} (${row.domains[lo]!.toFixed(1)}/100).` +
        (worst ? ` The series furthest into stress is ${inText(worst.name)} at ${formatRaw(worst.value!, worst.unit)}${longUnit(worst.unit) ? ` ${longUnit(worst.unit)}` : ''} (World Bank, ${worst.year}).` : ''),
    },
  ];
  if (chart.length >= 5) {
    const d = row.score - first.value;
    facts.push({
      q: `How has ${economy.name} changed since ${first.year}?`,
      a: `Its structural index was ${first.value.toFixed(1)} in ${first.year} and ${row.score.toFixed(1)} in ${snapshot.year}, ${Math.abs(d) < 0.05 ? 'no net change' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(1)} points`}.` +
        (jump ? ` The sharpest one-year rise was ${jump.from} to ${jump.to} (+${jump.delta.toFixed(1)}).` : ''),
    });
  }
  facts.push({
    q: `Does ${economy.name} have the full Human Index score?`,
    a: `No. The full index covers ${FULL_INDEX_CODES.size} countries. ${economy.name} has the structural index, which uses only World Bank series, so the two scores should not be compared directly.`,
  });

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Countries', url: 'https://thehumanindex.org/countries' },
          { name: 'Structural index', url: 'https://thehumanindex.org/countries/structural' },
          { name: economy.name, url: `https://thehumanindex.org/country/${slug}` },
        ]}
      />
      <PageViewBeacon event="structural_country_viewed" properties={{ country_code: economy.iso2, country_name: economy.name, structural_score: row.score }} />

      {/* ── HERO ── */}
      <section className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-wrap items-start gap-x-4 gap-y-1 text-xs uppercase tracking-wider text-foreground-muted font-medium">
            <Link href="/countries/structural" className="hover:text-foreground transition-colors">← Structural ranking</Link>
            <span aria-hidden="true">·</span>
            <span>{REGION_LABELS[economy.region]}</span>
            <span aria-hidden="true">·</span>
            <span>{INCOME_LABELS[economy.income]}</span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 mt-6">
            <div className="flex flex-wrap items-end gap-4">
              <span className="text-5xl sm:text-6xl" aria-hidden="true">{flagFor(economy.iso2)}</span>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold leading-none tracking-tight">{economy.name}</h1>
            </div>
            <ShareButton
              url={`/country/${slug}`}
              title={`${economy.name}: structural index on The Human Index`}
              text={summary(c)}
              surface="structural_country"
              variant="full"
            />
          </div>

          <div role="note" className="mt-8 max-w-2xl rounded-lg border border-border-strong bg-background p-4">
            <p className="text-sm font-semibold">Structural index only</p>
            <p className="mt-1 text-sm text-foreground-muted text-pretty">
              This score uses World Bank data alone. It is not the full Human Index, and the two should not be compared directly.{' '}
              <Link href="/methodology#structural-coverage" className={link}>How the structural index works</Link>
            </p>
          </div>

          <dl className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-6">
            <div>
              <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">Structural index, {snapshot.year}</dt>
              <dd className="flex items-baseline gap-3 flex-wrap">
                <span className="font-mono tabular-nums text-5xl sm:text-6xl font-semibold">{row.score.toFixed(1)}</span>
                <StressBand band={row.band} score={null} showScore={false} variant="pill" size="lg" />
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">Structural rank</dt>
              <dd className="font-mono tabular-nums text-2xl font-semibold">
                #{row.rank} <span className="text-base font-normal text-foreground-muted">of {snapshot.count}</span>
              </dd>
              <dd className="text-xs text-foreground-subtle">1 = most stressed</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">Inputs available</dt>
              <dd className="font-mono tabular-nums text-2xl font-semibold">{row.inputs} <span className="text-base font-normal text-foreground-muted">of {HSI_INPUTS_TOTAL}</span></dd>
              {carried > 0 && <dd className="text-xs text-foreground-subtle">{carried} from before {snapshot.year}</dd>}
            </div>
          </dl>
        </div>
      </section>

      <KeyFacts facts={facts} title={`${economy.name} at a glance`} />

      {/* ── CHART ── */}
      {chart.length >= 5 && (
        <section id="history" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-24">
          <h2 className={h2}>{economy.name}, {first.year}–{snapshot.year}</h2>
          <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
            Structural index by year. {first.year > 2000 && `Earlier years have too few World Bank series to score. `}
            {jump && 'The shaded band marks the sharpest one-year rise.'}
          </p>
          <AnnualHistoryChart data={chart} highlight={jump} annotations={eventsFor(economy.iso2)} />
          <p className="mt-3 text-xs text-foreground-subtle">
            Source: World Bank Open Data (CC BY 4.0) · <Link href="/methodology#historical-series" className={link}>how it is built</Link>
            {' · '}<a href={`/api/historical/${slug}?indicators=1`} className={link}>JSON</a>
          </p>
        </section>
      )}

      {/* ── DOMAINS ── */}
      <section className={wrap}>
        <h2 className={h2}>Structural stress by domain</h2>
        <p className="text-foreground-muted max-w-2xl mb-8 text-pretty">
          Four domains. The technological domain of the full index has no World Bank series, so it is absent here and the other weights are rescaled.
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {HSI_DOMAINS.map(d => {
            const v = row.domains[d], b = bandFor(v);
            const used = inputs.filter(i => i.meta === d && i.stress !== null).length;
            const w = META_WEIGHT[d] / HSI_DOMAINS.reduce((a, x) => a + META_WEIGHT[x], 0);
            return (
              <div key={d} className="rounded-lg border border-border bg-background p-4">
                <MetaCategoryBadge meta={d} variant="dot" size="sm" />
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl font-semibold">{v !== null ? v.toFixed(1) : '—'}</span>
                  {b && <span className="text-xs font-medium" style={{ color: `var(--band-${b})` }}>{b}</span>}
                </div>
                <div className="mt-1 text-xs text-foreground-subtle tabular-nums">{used} of {DOMAIN_INPUTS[d]} series · weight {Math.round(w * 100)}%</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── PEERS ── */}
      <section className={wrap}>
        <h2 className={h2}>Compared with its peers</h2>
        <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
          Median structural index of each group in {snapshot.year}, {economy.name} included. Groups follow the World Bank classification.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
                <th scope="col" className="py-3 pr-4 font-medium text-left">Group</th>
                <th scope="col" className="py-3 pr-4 font-medium">Countries</th>
                <th scope="col" className="py-3 pr-4 font-medium">Median</th>
                <th scope="col" className="py-3 font-medium">{economy.name}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <tr key={g.label} className="border-b border-border text-right tabular-nums">
                  <th scope="row" className="py-2.5 pr-4 text-left font-medium">
                    {g.href && (g.href === '/countries/structural' || regionLinked) ? <Link href={g.href} className={link}>{g.label}</Link> : g.label}
                  </th>
                  <td className="py-2.5 pr-4 font-mono text-foreground-muted">{g.n}</td>
                  <td className="py-2.5 pr-4 font-mono">{g.median.toFixed(1)}</td>
                  <td className="py-2.5 font-mono">{g.diff > 0 ? '+' : g.diff < 0 ? '−' : ''}{Math.abs(g.diff).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── INPUTS ── */}
      <section id="inputs" className={`${wrap} scroll-mt-24`}>
        <h2 className={h2}>The {HSI_INPUTS_TOTAL} World Bank inputs</h2>
        <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
          Each series takes its latest value up to {snapshot.year}, carried forward for at most {CARRY_FORWARD_YEARS} years.
          {missing.length > 0 && ` ${missing.length === 1 ? 'One series has' : `${missing.length} series have`} no value in that window and ${missing.length === 1 ? 'is' : 'are'} left out, not estimated.`}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="py-3 pr-4 font-medium text-left">Series</th>
                <th scope="col" className="py-3 pr-4 font-medium text-left">Domain</th>
                <th scope="col" className="py-3 pr-4 font-medium text-right">Value</th>
                <th scope="col" className="py-3 pr-4 font-medium text-right">Year</th>
                <th scope="col" className="py-3 pr-4 font-medium text-left">Status</th>
                <th scope="col" className="py-3 pr-4 font-medium text-right">Stress 0–100</th>
                <th scope="col" className="py-3 font-medium text-left">World Bank code</th>
              </tr>
            </thead>
            <tbody>
              {inputs.map(i => (
                <tr key={i.id} className="border-b border-border">
                  <th scope="row" className="py-2.5 pr-4 text-left font-medium"><Link href={`/indicator/${i.id}`} prefetch={false} className="hover:underline underline-offset-2 decoration-foreground-subtle/40">{i.name}</Link></th>
                  <td className="py-2.5 pr-4 text-foreground-muted">{META_LABELS[i.meta]}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {i.value === null ? '—' : formatRaw(i.value, i.unit)}
                    {i.value !== null && longUnit(i.unit) && <span className="block text-xs font-sans text-foreground-subtle">{longUnit(i.unit)}</span>}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{i.year ?? '—'}</td>
                  <td className="py-2.5 pr-4 text-xs text-foreground-muted whitespace-nowrap">
                    {i.value === null ? 'No recent value' : i.carried ? `Carried forward ${snapshot.year - i.year!}y` : 'Current'}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">{i.stress === null ? '—' : i.stress.toFixed(0)}</td>
                  <td className="py-2.5"><a href={`https://data.worldbank.org/indicator/${i.wbCode}?locations=${economy.iso2}`} rel="noopener" className={`font-mono text-xs ${link}`}>{i.wbCode}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── WHY NO FULL INDEX ── */}
      <section id="why" className={`${wrap} scroll-mt-24`}>
        <h2 className={h2}>Why no full index for {economy.name}?</h2>
        <div className="max-w-2xl space-y-3 text-foreground-muted text-pretty">
          <p>
            The full index also draws on surveys and specialist sources, such as reported loneliness, social trust, daily stress and screen time.
            We currently collect those for {FULL_INDEX_CODES.size} countries. We do not estimate them for the rest.
          </p>
          <p>
            The World Bank publishes its series for most of the world on one definition, so the structural index can go wider with fewer inputs.
          </p>
          <CoverageLine count={snapshot.count} />
        </div>
      </section>

      {/* ── CITE + DOWNLOAD ── */}
      <section id="cite" className={`${wrap} scroll-mt-24`}>
        <div className="grid lg:grid-cols-2 gap-8">
          <CiteBox title={`${economy.name} — structural index ${snapshot.year} (${HSI_METHOD_VERSION})`} url={`https://thehumanindex.org/country/${slug}`} archived={false} />
          <div className="rounded-lg border border-border bg-background-alt/30 p-5">
            <h3 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">Download</h3>
            <ul className="space-y-2 text-sm">
              <li><a className={link} href={`/api/export?dataset=historical&country=${slug}`}>Structural index by year (CSV)</a> <span className="text-foreground-subtle">· CC BY-NC 4.0</span></li>
              <li><a className={link} href={`/api/export?dataset=worldbank&country=${slug}`}>World Bank inputs (CSV)</a> <span className="text-foreground-subtle">· raw annual values · World Bank, CC BY 4.0</span></li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
