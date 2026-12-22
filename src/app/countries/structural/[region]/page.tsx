import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BreadcrumbJsonLd, ItemListJsonLd } from '@/components/JsonLd';
import { CoverageLine } from '@/components/structural/CoverageLine';
import { StructuralTable } from '@/components/structural/StructuralTable';
import { loadStructuralSnapshot, median, publishedRegions } from '@/lib/history/structural';
import { isRegionId, REGION_LABELS } from '@/lib/history/universe';

export const revalidate = 86400;

// Rendered on first hit, then cached (same as /country/[code]).
export async function generateStaticParams() {
  return [];
}

async function load(region: string) {
  if (!isRegionId(region)) return null;
  const snap = await loadStructuralSnapshot();
  if (!snap || !publishedRegions(snap).includes(region)) return null;
  return { id: region, label: REGION_LABELS[region], snap, rows: snap.rows.filter(r => r.region === region) };
}

const urlFor = (id: string) => `https://thehumanindex.org/countries/structural/${id}`;

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }): Promise<Metadata> {
  const d = await load((await params).region);
  if (!d) return { title: 'Region not found', robots: { index: false } };
  const title = `${d.label}: structural index ranking ${d.snap.year}`;
  const description = `${d.rows.length} countries in ${d.label} ranked on the ${d.snap.year} structural index, built from World Bank data only. Most stressed: ${d.rows[0].name} (${d.rows[0].score.toFixed(1)}/100).`;
  return {
    title, description,
    alternates: { canonical: urlFor(d.id) },
    openGraph: { title: `${title} — The Human Index`, description, url: urlFor(d.id), type: 'website', siteName: 'The Human Index' },
  };
}

export default async function RegionRankingPage({ params }: { params: Promise<{ region: string }> }) {
  const d = await load((await params).region);
  if (!d) notFound();
  const { snap, rows, label } = d;
  const top = rows[0], calm = rows[rows.length - 1];
  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Countries', url: 'https://thehumanindex.org/countries' },
          { name: 'Structural index', url: 'https://thehumanindex.org/countries/structural' },
          { name: label, url: urlFor(d.id) },
        ]}
      />
      <ItemListJsonLd name={`${label}: structural index ranking ${snap.year}`} url={urlFor(d.id)} items={rows.map(r => ({ name: r.name, url: `https://thehumanindex.org/country/${r.iso2.toLowerCase()}` }))} />
      <section className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <Link href="/countries/structural" className="text-xs uppercase tracking-wider text-foreground-muted font-medium hover:text-foreground">← Structural ranking, all regions</Link>
          <h1 className="mt-4 font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">{label}</h1>
          <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl">
            Structural index {snap.year}, World Bank data only. {top.name} is the most stressed of the {rows.length} scored countries in this
            region ({top.score.toFixed(1)}) and {calm.name} the least ({calm.score.toFixed(1)}). The regional median is{' '}
            {median(rows.map(r => r.score))!.toFixed(1)}, against {median(snap.rows.map(r => r.score))!.toFixed(1)} for all {snap.count}.
          </p>
          <CoverageLine count={snap.count} className="mt-4 text-sm text-foreground-muted max-w-2xl" />
        </div>
      </section>
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <StructuralTable rows={rows} regional caption={`Structural index ${snap.year}, ${label}, most stressed first`} />
        <p className="mt-6 text-xs text-foreground-subtle">Source: World Bank Open Data (CC BY 4.0). Regions follow the World Bank classification.</p>
      </section>
    </div>
  );
}
