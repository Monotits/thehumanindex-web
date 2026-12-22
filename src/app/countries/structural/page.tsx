import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd, ItemListJsonLd } from '@/components/JsonLd';
import { CoverageLine, coverageText } from '@/components/structural/CoverageLine';
import { StructuralTable } from '@/components/structural/StructuralTable';
import { loadStructuralSnapshot, publishedRegions } from '@/lib/history/structural';
import { REGION_LABELS } from '@/lib/history/universe';

export const revalidate = 86400; // daily; the structural cron also revalidates on demand

const URL = 'https://thehumanindex.org/countries/structural';

export async function generateMetadata(): Promise<Metadata> {
  const snap = await loadStructuralSnapshot();
  const title = 'Structural index: country ranking';
  const description = snap
    ? `${coverageText(snap.count)}. The ${snap.year} structural ranking, built from World Bank data only.`
    : 'Country ranking on the structural index, built from World Bank data only.';
  return {
    title, description,
    alternates: { canonical: URL },
    ...(snap ? {} : { robots: { index: false } }),
    openGraph: { title: `${title} — The Human Index`, description, url: URL, type: 'website', siteName: 'The Human Index' },
  };
}

export default async function StructuralRankingPage() {
  const snap = await loadStructuralSnapshot();
  const regions = snap ? publishedRegions(snap) : [];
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
            Structural index ranking{snap && `, ${snap.year}`}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl">
            A narrower score than the full index: World Bank data only, four domains, same 0–100 scale. A country&apos;s structural score will
            differ from its full index score, so read each ranking on its own.
          </p>
          {snap && <CoverageLine count={snap.count} className="mt-4 text-sm text-foreground-muted max-w-2xl" />}
        </div>
      </section>
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {!snap ? (
          <p className="text-sm text-foreground-muted">The structural ranking has not been computed yet.</p>
        ) : (
          <>
            <ItemListJsonLd
              name={`Structural index ranking ${snap.year}`}
              url={URL}
              items={snap.rows.map(r => ({ name: r.name, url: `https://thehumanindex.org/country/${r.iso2.toLowerCase()}` }))}
            />
            <nav aria-label="Rankings by region" className="mb-8 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <span className="text-foreground-subtle">By region:</span>
              {regions.map(id => (
                <Link key={id} href={`/countries/structural/${id}`} className="text-foreground-muted underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">{REGION_LABELS[id]}</Link>
              ))}
            </nav>
            <StructuralTable rows={snap.rows} caption={`Structural index ${snap.year}, ${snap.count} countries, most stressed first`} />
            <p className="mt-6 text-xs text-foreground-subtle max-w-2xl text-pretty">
              Source: World Bank Open Data (CC BY 4.0). Countries with too few series are not scored.{' '}
              <a href="/api/export?dataset=historical&scope=all" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">Download all years (CSV)</a>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
