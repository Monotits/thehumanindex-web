import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CiteBox } from '@/components/cite/CiteBox';
import { KeyFacts, longDateUTC, ordinal, type Fact } from '@/components/geo/KeyFacts';
import { BreadcrumbJsonLd, ItemListJsonLd } from '@/components/JsonLd';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { StressBand } from '@/components/ui/StressBand';
import { fallbackName, pairSlug } from '@/lib/compare/pairs';
import {
  COUNTRY_GROUPS, getGroup, groupHeading, MEMBERSHIP_AS_OF, trackedMembers, untrackedMembers, type CountryGroup,
} from '@/lib/groups/catalog';
import { gapPhrase, groupPairs, groupStats, inSentence, signedGap, type GroupStats } from '@/lib/groups/derive';
import { loadGroupData } from '@/lib/groups/load';
import { bandFor, META_INDEXES, META_LABELS } from '@/lib/ui/tokens';

export const revalidate = 86400;

// If the database cannot be reached from the build, prerender nothing (pages
// render on first hit) instead of caching empty pages — same as /compare/[pair].
export async function generateStaticParams() {
  return (await loadGroupData()) ? COUNTRY_GROUPS.map(g => ({ slug: g.slug })) : [];
}

type Params = { params: Promise<{ slug: string }> };

const linkCls = 'underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground';
const urlFor = (g: CountryGroup) => `https://thehumanindex.org/groups/${g.slug}`;

async function load(slug: string) {
  const group = getGroup(slug);
  if (!group) return null;
  const data = await loadGroupData();
  return { group, asOf: data?.asOf ?? null, stats: data ? groupStats(group.members, data.ranked, data.scores) : null };
}

/** "The 7 G7 countries" when all are covered, "The 7 tracked EU countries" when not. */
function subject(g: CountryGroup, s: GroupStats): string {
  const partial = s.members.length < g.members.length;
  return `the ${s.members.length} ${partial ? 'tracked ' : ''}${g.adjective} countries`;
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const d = await load((await params).slug);
  if (!d) return { title: 'Group not found', robots: { index: false } };
  const { group: g, stats: s } = d;
  const url = urlFor(g);
  const title = `${groupHeading(g)} ranked by stress score, ${new Date().getUTCFullYear()}`;
  const coverage = `${trackedMembers(g).length} of ${g.members.length} members tracked`;
  const description = s
    ? `${capital(subject(g, s))} average ${s.avg.toFixed(1)}/100, ${gapPhrase(s.gap)} the tracked-country average. Most stressed: ${s.members[0].name}. Least: ${s.members[s.members.length - 1].name}. ${coverage}.`
    : `${groupHeading(g)} ranked by composite stress score and five domains. ${coverage}.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(s ? {} : { robots: { index: false, follow: true } }), // nothing to index without data
    openGraph: { title, description, url, type: 'website', siteName: 'The Human Index', images: ['/og-image.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image.png'] },
  };
}

export default async function GroupPage({ params }: Params) {
  const d = await load((await params).slug);
  if (!d) notFound();
  const { group: g, stats: s, asOf } = d;
  const missing = untrackedMembers(g).map(fallbackName).sort((a, b) => a.localeCompare(b));
  const url = urlFor(g);
  const heading = groupHeading(g);

  if (!s) {
    return (
      <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-serif text-4xl font-semibold">{heading}</h1>
        <p className="mt-5 text-foreground-muted">No scores available for this group right now.</p>
      </div>
    );
  }

  const top = s.members[0], calm = s.members[s.members.length - 1];
  const n = s.members.length;
  const partial = n < g.members.length;
  const coverage = partial
    ? `${n} of the ${g.members.length} member countries are tracked, so this average describes those ${n} and not ${g.definite} as a whole.`
    : `All ${n} member countries are tracked.`;
  const answer = `As of ${longDateUTC(asOf)}, ${subject(g, s)} average ${s.avg.toFixed(1)} out of 100 on The Human Index composite, ${gapPhrase(s.gap)} the average of all ${s.total} tracked countries (${s.allAvg.toFixed(1)}). ${capital(inSentence(top))} is the most stressed (${top.score.toFixed(1)}) and ${inSentence(calm)} the least (${calm.score.toFixed(1)}).`;

  const byLevel = [...s.domains].sort((a, b) => b.group - a.group);
  const byGap = [...s.domains].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const hi = byLevel[0], lo = byLevel[byLevel.length - 1], widest = byGap[0];
  // Domains level at one decimal are named together.
  const tied = (v: number) => byLevel.filter(d => d.group === v).map(d => META_LABELS[d.meta].toLowerCase());
  const domainNames = (v: number) => `the ${tied(v).join(' and ')} domain${tied(v).length > 1 ? 's' : ''}`;
  const domainText = byLevel.length >= 2 && hi.group !== lo.group
    ? `${capital(domainNames(hi.group))} ${tied(hi.group).length > 1 ? 'are' : 'is'} the most stressed on average (${hi.group.toFixed(1)}/100) and ${domainNames(lo.group)} the least (${lo.group.toFixed(1)}/100).` +
      (widest.gap !== 0
        ? ` The widest gap to the average of all tracked countries is in the ${META_LABELS[widest.meta].toLowerCase()} domain: ${widest.group.toFixed(1)} against ${widest.all.toFixed(1)}.`
        : '')
    : null;

  const facts: Fact[] = [
    { q: `What is the average stress score of ${g.definite}?`, a: `${answer} ${coverage}` },
    {
      q: `Which ${g.adjective} country is the most stressed?`,
      a: `${capital(inSentence(top))}, with a composite of ${top.score.toFixed(1)} out of 100 (${bandFor(top.score)} band). It ranks ${ordinal(top.rank)} of all ${s.total} tracked countries, where 1st is the most stressed.${partial ? ' Untracked members are not compared.' : ''}`,
    },
    ...(domainText ? [{ q: `In which domain are ${g.adjective} countries most stressed?`, a: domainText }] : []),
    {
      q: `How is the ${g.adjective} average calculated?`,
      a: `It is the unweighted mean of the members' scores: every tracked member counts the same, whatever its population or GDP. Membership was checked on ${longDateUTC(MEMBERSHIP_AS_OF)}.`,
    },
  ];

  const pairs = groupPairs(s.members);
  const allPairs = pairs.length === (n * (n - 1)) / 2;
  const th = 'py-3 pr-4 font-medium whitespace-nowrap';

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Country groups', url: 'https://thehumanindex.org/groups' },
          { name: heading, url },
        ]}
      />
      <ItemListJsonLd
        name={`${heading} by composite stress score, most stressed first`}
        url={url}
        items={s.members.map(m => ({ name: m.name, url: `https://thehumanindex.org/country/${m.code.toLowerCase()}` }))}
      />

      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <Link href="/groups" className="text-xs uppercase tracking-wider text-foreground-muted font-medium hover:text-foreground">← All country groups</Link>
          <h1 className="mt-4 font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">{heading}</h1>
          <p className="mt-5 text-base sm:text-lg text-pretty max-w-3xl leading-relaxed">{answer}</p>
          <p className="mt-3 text-sm text-foreground-muted text-pretty max-w-3xl">{coverage}</p>
          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-6">
            {[
              { label: `${g.name} average`, value: s.avg.toFixed(1) },
              { label: 'All tracked countries', value: s.allAvg.toFixed(1) },
              { label: 'Members tracked', value: `${n} of ${g.members.length}` },
            ].map(x => (
              <div key={x.label}>
                <dt className="text-xs uppercase tracking-wider text-foreground-subtle mb-1">{x.label}</dt>
                <dd className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold">{x.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Members, most stressed first</h2>
        <p className="text-foreground-muted max-w-2xl mb-6">
          Composite and domain scores from 0 to 100, higher = more stress. Overall rank is among all {s.total} tracked countries.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">{heading} by composite stress score</caption>
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
                <th scope="col" className={`${th} text-left`}>Country</th>
                <th scope="col" className={th}>Composite</th>
                <th scope="col" className={`${th} text-left`}>Band</th>
                <th scope="col" className={th}>Overall rank</th>
                {META_INDEXES.map(m => <th key={m} scope="col" className={th}>{META_LABELS[m]}</th>)}
              </tr>
            </thead>
            <tbody>
              {s.members.map(m => (
                <tr key={m.code} className="border-b border-border text-right">
                  <th scope="row" className="py-2.5 pr-4 text-left font-medium whitespace-nowrap">
                    <Link href={`/country/${m.code.toLowerCase()}`} prefetch={false} className="inline-flex items-center gap-2 hover:underline underline-offset-2">
                      <span aria-hidden="true">{m.flag}</span>{m.name}
                    </Link>
                  </th>
                  <td className="py-2.5 pr-4 font-mono tabular-nums font-semibold">{m.score.toFixed(1)}</td>
                  <td className="py-2.5 pr-4 text-left"><StressBand score={m.score} showScore={false} variant="pill" size="sm" /></td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-foreground-muted">{m.rank}</td>
                  {META_INDEXES.map(x => (
                    <td key={x} className="py-2.5 pr-4 font-mono tabular-nums text-foreground-muted">{m.domains[x]?.toFixed(1) ?? '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {domainText && (
        <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Average by domain</h2>
          <p className="text-foreground-muted max-w-2xl mb-6 text-pretty">{domainText}</p>
          <div className="overflow-x-auto">
            <table className="w-full max-w-3xl text-sm border-collapse">
              <caption className="sr-only">Average domain scores, {g.name} against all tracked countries</caption>
              <thead>
                <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
                  <th scope="col" className={`${th} text-left`}>Domain</th>
                  <th scope="col" className={th}>{g.name}</th>
                  <th scope="col" className={th}>All tracked</th>
                  <th scope="col" className={th}>Difference</th>
                </tr>
              </thead>
              <tbody>
                {s.domains.map(x => (
                  <tr key={x.meta} className="border-b border-border text-right">
                    <th scope="row" className="py-3 pr-4 text-left font-normal"><MetaCategoryBadge meta={x.meta} variant="dot" size="sm" /></th>
                    <td className="py-3 pr-4 font-mono tabular-nums font-semibold">{x.group.toFixed(1)}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-foreground-muted">{x.all.toFixed(1)}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums">{signedGap(x.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="border-t border-border"><KeyFacts facts={facts} /></div>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Compare members</h2>
        <p className="text-foreground-muted max-w-2xl mb-6">
          {allPairs
            ? 'Side by side: domains, indicators and sources.'
            : <>The highest against the lowest, then neighbours in the ranking. Any other pair is on the <Link href="/compare" className={linkCls}>compare page</Link>.</>}
        </p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {pairs.map(([a, b]) => (
            <li key={`${a.code}-${b.code}`}>
              <Link href={`/compare/${pairSlug(a.code, b.code)}`} prefetch={false} className={linkCls}>{a.name} vs {b.name}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section id="cite" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <div className="grid lg:grid-cols-2 gap-8 [&>*]:min-w-0">
          <CiteBox title={`${heading} — civilizational stress scores`} url={url} accessed={asOf ?? undefined} />
          <div className="rounded-lg border border-border bg-background-alt/30 p-5 text-sm">
            <h2 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">Membership and method</h2>
            <p className="text-foreground-muted">
              {g.members.length} member countries, checked {longDateUTC(MEMBERSHIP_AS_OF)}. Source:{' '}
              <a href={g.source.url} target="_blank" rel="noopener noreferrer" className={linkCls}>{g.source.label}</a>.
            </p>
            {g.note && <p className="mt-3 text-foreground-muted">{g.note}</p>}
            {missing.length > 0 && (
              <details className="mt-3 text-foreground-muted">
                <summary className="cursor-pointer">{missing.length} member{missing.length === 1 ? '' : 's'} not tracked</summary>
                <p className="mt-2">{missing.join(', ')}</p>
              </details>
            )}
            <p className="mt-3 text-foreground-muted">
              Averages are unweighted means of the tracked members. <Link href="/methodology" className={linkCls}>How scores are computed</Link>
            </p>
          </div>
        </div>
      </section>

      <nav aria-label="Other country groups" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-xl sm:text-2xl font-semibold mb-4">Other groups</h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {COUNTRY_GROUPS.filter(o => o.slug !== g.slug).map(o => (
            <li key={o.slug}><Link href={`/groups/${o.slug}`} prefetch={false} className={linkCls}>{o.name}</Link></li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
