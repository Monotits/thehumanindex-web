import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd, ItemListJsonLd } from '@/components/JsonLd';
import { ComparePicker } from '@/components/compare/ComparePicker';
import { longDateUTC } from '@/components/geo/KeyFacts';
import { loadOverview } from '@/lib/compare/load';
import { round1 } from '@/lib/compare/derive';
import { fallbackName, FEATURED_PAIRS, pairSlug, type RankedCountry } from '@/lib/compare/pairs';
import { bandFor } from '@/lib/ui/tokens';

const description =
  'Put any two tracked countries side by side: composite stress score, five domains, every indicator with its source, and the annual index since 2000.';

export const metadata: Metadata = {
  title: 'Compare countries: stress index side by side',
  description,
  openGraph: {
    title: 'Compare countries — The Human Index',
    description,
    url: 'https://thehumanindex.org/compare',
    type: 'website',
    siteName: 'The Human Index',
  },
  alternates: { canonical: 'https://thehumanindex.org/compare' },
};

export const revalidate = 86400; // daily: data changes once a day; crons revalidate on demand

export default async function CompareIndexPage() {
  // At build an unreachable database must not fail the deploy; at runtime the
  // error is rethrown so ISR keeps the last good page.
  const overview = await loadOverview().catch(e => {
    if (process.env.NEXT_PHASE === 'phase-production-build') return null;
    throw e;
  });
  const ranked = overview?.ranked ?? [];
  const countries = overview?.countries.map(c => ({ code: c.code, name: c.name }))
    ?? (await import('@/lib/live/pipeline')).DEFAULT_COUNTRY_CODES
      .map(code => ({ code, name: fallbackName(code) }))
      .sort((x, y) => x.name.localeCompare(y.name));
  const score = new Map<string, RankedCountry>(ranked.map(r => [r.code, r]));
  const name = new Map(countries.map(c => [c.code, c.name]));
  const featured = FEATURED_PAIRS
    .filter(([a, b]) => name.has(a) && name.has(b))
    .map(([a, b]) => ({ a, b, slug: pairSlug(a, b), title: `${name.get(a)} vs ${name.get(b)}`, sa: score.get(a), sb: score.get(b) }));
  const top = ranked[0], bottom = ranked[ranked.length - 1];

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd items={[{ name: 'Home', url: 'https://thehumanindex.org' }, { name: 'Compare', url: 'https://thehumanindex.org/compare' }]} />
      <ItemListJsonLd
        name="Country stress comparisons"
        url="https://thehumanindex.org/compare"
        items={featured.map(f => ({ name: f.title, url: `https://thehumanindex.org/compare/${f.slug}` }))}
      />
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs uppercase tracking-wider text-foreground-muted mb-3 font-medium">Compare · {countries.length} countries</p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
            Two countries, side by side.
          </h1>
          <p className="mt-5 mb-8 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl leading-relaxed">
            {top && bottom && top !== bottom
              ? <>As of {longDateUTC(overview!.asOf)}, scores run from {bottom.score.toFixed(1)} ({bottom.name}) to {top.score.toFixed(1)} ({top.name}) on
                a 0–100 scale where higher means more stress. Pick any two countries to see where the difference comes from.</>
              : description}
          </p>
          <ComparePicker countries={countries} initial={['GB', 'US']} />
        </div>
      </header>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-6">Start with a pair</h2>
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="text-left py-3 pr-3 font-medium">Comparison</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">First</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">Second</th>
                <th scope="col" className="text-right py-3 pr-3 font-medium">Gap</th>
              </tr>
            </thead>
            <tbody>
              {featured.map(f => (
                <tr key={f.slug} className="border-b border-border">
                  <th scope="row" className="text-left py-3 pr-3 font-medium">
                    <Link href={`/compare/${f.slug}`} className="hover:underline underline-offset-2">{f.title}</Link>
                  </th>
                  {[f.sa, f.sb].map((s, i) => {
                    const band = bandFor(s?.score);
                    return (
                      <td key={i} className="py-3 pr-3 text-right font-mono tabular-nums" style={{ color: band ? `var(--band-${band})` : undefined }}>
                        {s?.score.toFixed(1) ?? '—'}
                      </td>
                    );
                  })}
                  <td className="py-3 pr-3 text-right font-mono tabular-nums text-foreground-muted">
                    {f.sa && f.sb ? Math.abs(round1(f.sa.score) - round1(f.sb.score)).toFixed(1) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-6">All comparisons by country</h2>
        <div className="divide-y divide-border border-y border-border">
          {countries.map(c => (
            <details key={c.code} className="py-3">
              <summary className="cursor-pointer font-medium">{c.name}</summary>
              <ul className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4 text-sm text-foreground-muted">
                {countries.filter(o => o.code !== c.code).map(o => (
                  <li key={o.code}>
                    {/* 600 links: no viewport prefetching */}
                    <Link prefetch={false} href={`/compare/${pairSlug(c.code, o.code)}`} className="hover:text-foreground hover:underline underline-offset-2">
                      vs {o.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
