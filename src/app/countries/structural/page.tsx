import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { CoverageLine, coverageText } from '@/components/structural/CoverageLine';
import { loadStructuralSnapshot } from '@/lib/history/structural';
import { LEVEL_NOTE } from '@/lib/history/profile';
import { flagFor, REGION_IDS, REGION_LABELS } from '@/lib/history/universe';

export const revalidate = 86400; // daily; the structural cron also revalidates on demand

const URL = 'https://thehumanindex.org/countries/structural';
const link = 'underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground';

export async function generateMetadata(): Promise<Metadata> {
  const snap = await loadStructuralSnapshot();
  const title = 'Structural index: country directory';
  const description = (snap ? `${coverageText(snap.count)}. ` : '') +
    'Alphabetical directory of country time series built from World Bank data. Read the change over time; levels are not comparable between countries.';
  return {
    title, description,
    alternates: { canonical: URL },
    ...(snap ? {} : { robots: { index: false } }),
    openGraph: { title: `${title} — The Human Index`, description, url: URL, type: 'website', siteName: 'The Human Index' },
  };
}

export default async function StructuralDirectoryPage() {
  const snap = await loadStructuralSnapshot();
  const regions = snap ? REGION_IDS.map(id => ({ id, rows: snap.rows.filter(r => r.region === id) })).filter(g => g.rows.length > 0) : [];
  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Countries', url: 'https://thehumanindex.org/countries' },
          { name: 'Structural index', url: URL },
        ]}
      />
      <section className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <Link href="/countries" className="text-xs uppercase tracking-wider text-foreground-muted font-medium hover:text-foreground">← Countries with the full index</Link>
          <h1 className="mt-4 font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
            Structural index, country by country
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl">
            One time series per country{snap && `, up to ${snap.year}`}, built from World Bank data only. {LEVEL_NOTE} That is why this
            directory is alphabetical and shows no scores.{' '}
            <Link href="/methodology#structural-coverage" className={link}>Why not?</Link>
          </p>
          {snap && <CoverageLine count={snap.count} className="mt-4 text-sm text-foreground-muted max-w-2xl" />}
        </div>
      </section>
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {!snap ? (
          <p className="text-sm text-foreground-muted">The structural index has not been computed yet.</p>
        ) : (
          <>
            <nav aria-label="Regions" className="mb-10 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {regions.map(g => <a key={g.id} href={`#${g.id}`} className={`text-foreground-muted ${link}`}>{REGION_LABELS[g.id]}</a>)}
            </nav>
            {regions.map(g => (
              <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`} className="mb-12 scroll-mt-24">
                <h2 id={`${g.id}-h`} className="font-serif text-2xl font-semibold mb-4">
                  {REGION_LABELS[g.id]} <span className="text-base font-normal text-foreground-subtle tabular-nums">({g.rows.length})</span>
                </h2>
                <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 border-t border-border">
                  {g.rows.map(r => (
                    <li key={r.iso2} className="border-b border-border">
                      <Link href={`/country/${r.iso2.toLowerCase()}${r.full ? '#history' : ''}`} prefetch={false} className="group flex items-center gap-3 py-2.5 text-sm">
                        <span aria-hidden="true">{flagFor(r.iso2)}</span>
                        <span className="font-medium group-hover:underline underline-offset-2 decoration-foreground-subtle/40">{r.name}</span>
                        {r.full && <span className="ml-auto text-xs text-foreground-subtle">also full index</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="text-xs text-foreground-subtle max-w-2xl text-pretty">
              Source: World Bank Open Data (CC BY 4.0). Regions follow the World Bank classification. Countries with too few series are not
              listed. <a href="/api/export?dataset=historical&scope=all" className={link}>Download all years (CSV)</a>: scores in the file
              are not comparable between countries.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
