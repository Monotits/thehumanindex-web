/**
 * /country/[code] for countries WITHOUT the full composite: the structural
 * index variant. Every sentence is generated from the numbers on the page.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { KeyFacts, type Fact } from '@/components/geo/KeyFacts';
import { AnnualHistoryChart } from '@/components/history/AnnualHistoryChart';
import { CiteBox } from '@/components/cite/CiteBox';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { PageViewBeacon } from '@/components/PageViewBeacon';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { ShareButton } from '@/components/ui/ShareButton';
import { META_LABELS, META_WEIGHT } from '@/lib/ui/tokens';
import { formatRaw } from '@/lib/share/rankings';
import { CARRY_FORWARD_YEARS, HSI_METHOD_VERSION, HSI_START_YEAR } from '@/lib/history/annual';
import { DOMAIN_INPUTS, domainScore, HSI_DOMAINS, HSI_INPUTS_TOTAL } from '@/lib/history/coverage';
import { eventsFor } from '@/lib/history/events';
import { biggestJump } from '@/lib/history/present';
import { boundText, changeSentence, changeWords, LEVEL_NOTE, seriesDiff, signed, type Horizon } from '@/lib/history/profile';
import { loadStructuralCountry, type StructuralCountry, type StructuralInput } from '@/lib/history/structural';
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

/** Change of an input in its own unit; differences between percentages are percentage points. */
function inputDelta(i: StructuralInput): string {
  const d = i.value! - i.first!.value, pct = !!i.unit && i.unit.trim().startsWith('%');
  const n = pct ? `${Math.abs(d).toFixed(Math.abs(d) < 1 ? 2 : 1)} pp` : formatRaw(Math.abs(d), i.unit);
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}${n}`;
}

const list = (items: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(items);

function summary({ economy, year, history, horizons }: StructuralCountry): string {
  return horizons[0]
    ? changeSentence(economy.name, horizons[0])
    : `${economy.name}'s structural index is ${history[0].composite!.toFixed(1)} in ${year}, its first scored year.`;
}

export async function structuralMetadata(code: string): Promise<Metadata> {
  const c = await loadStructuralCountry(code);
  if (!c) return { title: 'Country not found', robots: { index: false } };
  const { economy, year, history, horizons } = c;
  const url = `https://thehumanindex.org/country/${economy.iso2.toLowerCase()}`;
  const description = `${summary(c)} A time series for one country from World Bank data, not a comparison between countries.`;
  const span = `${economy.name} structural index, ${history[0].year}–${year}`;
  const title = horizons[0] ? `${span}: ${changeWords(horizons[0].change)}` : `${economy.name} structural index, ${year}`;
  const og = `${title} — The Human Index`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: og, description, url, type: 'website', siteName: 'The Human Index' },
    twitter: { card: 'summary_large_image', title: og, description },
  };
}

export async function StructuralCountryPage({ code }: { code: string }) {
  const c = await loadStructuralCountry(code);
  if (!c) notFound(); // unknown code, below the coverage threshold, or no data yet
  const { economy, year, count, history, horizons, inputs, observations } = c;
  const slug = economy.iso2.toLowerCase();
  const last = history[history.length - 1];
  const chart = history.map(h => ({
    year: h.year, value: h.composite as number,
    meta: Object.fromEntries(HSI_DOMAINS.map(d => [d, domainScore(h.meta, d)])),
  }));
  const first = chart[0], jump = biggestJump(history);
  const main: Horizon | undefined = horizons[0];
  const nameOf = new Map(inputs.map(i => [i.id, inText(i.name)]));
  const names = (ids: string[]) => list(ids.filter(id => nameOf.has(id)).map(id => nameOf.get(id)!));
  const setChange = (d: { added: string[]; dropped: string[] }) =>
    [d.added.length && `${names(d.added)} came in`, d.dropped.length && `${names(d.dropped)} dropped out`].filter(Boolean).join('; ');
  const jumpSet = jump ? setChange(seriesDiff(observations, jump.from, jump.to)) : '';
  const usedInputs = inputs.filter(i => i.stress !== null);
  const missing = inputs.filter(i => i.value === null);
  const carried = inputs.filter(i => i.carried).length;
  const atBound = usedInputs.filter(i => i.bound !== null).length;

  const facts: Fact[] = [];
  if (main) facts.push({ q: `How has ${economy.name}'s structural index changed since ${main.from}?`, a: changeSentence(economy.name, main) });
  const recent = horizons.filter(h => h !== main);
  if (recent.length > 0) {
    facts.push({
      q: `What about the last ${recent.map(h => h.to - h.from).join(' and ')} years?`,
      a: recent.map(h => changeSentence(economy.name, h)).join(' '),
    });
  }
  const moved = main ? HSI_DOMAINS.filter(d => main.domains[d] !== null).sort((a, b) => Math.abs(main.domains[b]!) - Math.abs(main.domains[a]!)) : [];
  if (main && moved.length > 0) {
    facts.push({
      q: `Which domain changed the most in ${economy.name}?`,
      a: `${META_LABELS[moved[0]]}, ${changeWords(main.domains[moved[0]]!)} since ${main.from}. ` +
        `${moved.slice(1).map(d => `${META_LABELS[d]} is ${changeWords(main.domains[d]!)}`).join(', ')}.`,
    });
  }
  facts.push({ q: `Can ${economy.name}'s structural index be compared with another country's?`, a: `No. ${LEVEL_NOTE}` });
  facts.push({
    q: `Does ${economy.name} have the full Human Index score?`,
    a: `No. The full index covers ${FULL_INDEX_CODES.size} countries. ${economy.name} has the structural index, which uses only World Bank series, so the two scores should not be compared.`,
  });
  const th = 'py-3 pr-4 font-medium';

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
      <PageViewBeacon event="structural_country_viewed" properties={{ country_code: economy.iso2, country_name: economy.name }} />

      {/* ── HERO ── */}
      <section className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-wrap items-start gap-x-4 gap-y-1 text-xs uppercase tracking-wider text-foreground-muted font-medium">
            <Link href="/countries/structural" className="hover:text-foreground transition-colors">← All structural series</Link>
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

          <dl className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-6">
            {horizons.map((h, i) => (
              <div key={h.from}>
                <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">Change since {h.from}</dt>
                <dd className={`font-mono tabular-nums font-semibold ${i === 0 ? 'text-5xl sm:text-6xl' : 'text-2xl'}`}>
                  {signed(h.change)} <span className="text-base font-normal text-foreground-muted">points</span>
                </dd>
                {h.same && <dd className="text-xs text-foreground-subtle">{signed(h.same.change)} on the {h.same.series} series in both years</dd>}
              </div>
            ))}
            <div>
              <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">Level, {year}</dt>
              <dd className="font-mono tabular-nums text-2xl font-semibold">{last.composite!.toFixed(1)} <span className="text-base font-normal text-foreground-muted">of 100</span></dd>
              <dd className="text-xs text-foreground-subtle">higher = more stress</dd>
            </div>
          </dl>

          <div role="note" className="mt-8 max-w-2xl rounded-lg border border-border-strong bg-background p-4">
            <p className="text-sm font-semibold">Structural index only</p>
            <p className="mt-1 text-sm text-foreground-muted text-pretty">
              {LEVEL_NOTE} The series uses World Bank data alone and is not the full Human Index.{' '}
              <Link href="/methodology#structural-coverage" className={link}>How the structural index works</Link>
            </p>
          </div>
        </div>
      </section>

      {/* ── CHART ── */}
      {chart.length >= 2 && (
        <section id="history" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-b border-border scroll-mt-24">
          <h2 className={h2}>{economy.name}, {first.year}–{year}</h2>
          <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
            Structural index by year. {first.year > HSI_START_YEAR && 'Earlier years have too few World Bank series to score. '}
            {jump && `The shaded band marks the sharpest one-year rise, ${jump.from} to ${jump.to} (${signed(jump.delta)}).`}
            {jumpSet && ` The set of available series also changed that year: ${jumpSet}.`}
          </p>
          <AnnualHistoryChart data={chart} highlight={jump} annotations={eventsFor(economy.iso2)} />
          <p className="mt-3 text-xs text-foreground-subtle">
            Source: World Bank Open Data (CC BY 4.0) · <Link href="/methodology#historical-series" className={link}>how it is built</Link>
            {' · '}<a href={`/api/historical/${slug}?indicators=1`} className={link}>JSON</a>
          </p>
        </section>
      )}

      <KeyFacts facts={facts} title={`${economy.name} over time`} />

      {/* ── DOMAINS ── */}
      <section id="domains" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-24">
        <h2 className={h2}>Change by domain</h2>
        <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
          Points on the 0–100 scale, up to {year}. The technological domain of the full index has no World Bank series, so it is absent here and the other weights are rescaled.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full max-w-4xl text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
                <th scope="col" className={`${th} text-left`}>Domain</th>
                {horizons.map(h => <th key={h.from} scope="col" className={th}>Since {h.from}</th>)}
                <th scope="col" className={th}>Level, {year}</th>
                <th scope="col" className={th}>Series used</th>
                <th scope="col" className={th}>Weight</th>
              </tr>
            </thead>
            <tbody>
              {HSI_DOMAINS.map(d => {
                const v = domainScore(last.meta, d);
                const used = usedInputs.filter(i => i.meta === d);
                const w = META_WEIGHT[d] / HSI_DOMAINS.reduce((a, x) => a + META_WEIGHT[x], 0);
                return (
                  <tr key={d} className="border-b border-border text-right font-mono tabular-nums">
                    <th scope="row" className="py-2.5 pr-4 text-left font-sans font-medium">
                      <MetaCategoryBadge meta={d} variant="dot" size="sm" />
                      {v !== null && used.length > 0 && used.every(i => i.bound !== null) && (
                        <span className="mt-1 block max-w-xs text-xs font-normal text-foreground-subtle text-pretty">
                          Every available series here is at or beyond a bound of the scale ({used.map(i => `${inText(i.name)}: ${i.bound}`).join(', ')}).
                          The score is their average and cannot register further moves outside the bounds.
                        </span>
                      )}
                    </th>
                    {horizons.map(h => <td key={h.from} className="py-2.5 pr-4 font-semibold">{h.domains[d] === null ? '—' : signed(h.domains[d]!)}</td>)}
                    <td className="py-2.5 pr-4">{v !== null ? v.toFixed(1) : <span className="font-sans text-xs text-foreground-muted">not enough data</span>}</td>
                    <td className="py-2.5 pr-4 text-foreground-muted">{used.length} of {DOMAIN_INPUTS[d]}</td>
                    <td className="py-2.5 pr-4 text-foreground-muted">{Math.round(w * 100)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {horizons.some(h => h.added.length + h.dropped.length > 0) && (
          <div className="mt-5 max-w-2xl text-sm text-foreground-muted text-pretty">
            <p>The available series are not the same in every year, which moves the score by itself:</p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              {horizons.filter(h => h.added.length + h.dropped.length > 0).map(h => (
                <li key={h.from}>
                  Since {h.from}: {setChange(h)}.{h.same && ` On the ${h.same.series} series available in both years the index is ${changeWords(h.same.change)}.`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ── INPUTS ── */}
      <section id="inputs" className={`${wrap} scroll-mt-24`}>
        <h2 className={h2}>The {HSI_INPUTS_TOTAL} World Bank inputs</h2>
        <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">
          Each series takes its latest value up to {year}, carried forward for at most {CARRY_FORWARD_YEARS} years.
          {carried > 0 && ` ${carried} of the ${usedInputs.length} in use ${carried === 1 ? 'is' : 'are'} from before ${year}.`}
          {missing.length > 0 && ` ${missing.length === 1 ? 'One series has' : `${missing.length} series have`} no value in that window and ${missing.length === 1 ? 'is' : 'are'} left out, not estimated.`}
          {atBound > 0 && ` Values beyond a bound of the scale count as 0 or 100, so the ${atBound === 1 ? '' : `${atBound} `}series flagged below cannot register further moves in that direction.`}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className={`${th} text-left`}>Series</th>
                <th scope="col" className={`${th} text-left`}>Domain</th>
                <th scope="col" className={`${th} text-right`}>Value</th>
                <th scope="col" className={`${th} text-right`}>Year</th>
                <th scope="col" className={`${th} text-left`}>Status</th>
                <th scope="col" className={`${th} text-right`}>Own change</th>
                <th scope="col" className={`${th} text-right`}>On the 0–100 scale</th>
                <th scope="col" className="py-3 font-medium text-left">World Bank source</th>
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
                    {i.value === null ? 'No recent value' : i.carried ? `Carried forward ${year - i.year!}y` : 'Current'}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {i.first ? <>{inputDelta(i)}<span className="block text-xs font-sans text-foreground-subtle">since {i.first.year}</span></> : '—'}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {i.stress === null ? '—' : i.stress.toFixed(0)}
                    {i.bound && <span className="block text-xs font-sans text-foreground-subtle">{boundText(i.bound)}</span>}
                  </td>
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
            The World Bank publishes its series for most of the world on one definition, so a series over time can go wider with fewer inputs. It shows how {economy.name} has changed, not how it stands against others.
          </p>
          <CoverageLine count={count} />
        </div>
      </section>

      {/* ── CITE + DOWNLOAD ── */}
      <section id="cite" className={`${wrap} scroll-mt-24`}>
        <div className="grid lg:grid-cols-2 gap-8">
          <CiteBox title={`${economy.name} — structural index ${first.year}–${year} (${HSI_METHOD_VERSION})`} url={`https://thehumanindex.org/country/${slug}`} archived={false} />
          <div className="rounded-lg border border-border bg-background-alt/30 p-5">
            <h3 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">Download</h3>
            <ul className="space-y-2 text-sm">
              <li><a className={link} href={`/api/export?dataset=historical&country=${slug}`}>Structural index by year (CSV)</a> <span className="text-foreground-subtle">· not comparable between countries · CC BY-NC 4.0</span></li>
              <li><a className={link} href={`/api/export?dataset=worldbank&country=${slug}`}>World Bank inputs (CSV)</a> <span className="text-foreground-subtle">· raw annual values · World Bank, CC BY 4.0</span></li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
