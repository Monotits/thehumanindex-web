import type { Metadata } from 'next';
import { DATASET_CONCEPT_DOI, DATASET_RELEASES, doiUrl } from '@/lib/seo/doi';
import { DatasetJsonLd } from '@/components/JsonLd';
import Link from 'next/link';
import { CONTINENT_COUNT, COUNTRY_COUNT, INDICATOR_COUNT, PUBLISHER_COUNT } from '@/lib/siteFacts';

export const metadata: Metadata = {
  title: 'The Human Index Dataset — API + CSV access',
  description:
    `${COUNTRY_COUNT} countries, ${INDICATOR_COUNT} indicators, 5 meta-indexes. Pipeline checks daily; underlying sources publish on their own cadence. Free programmatic access via REST API.`,
  openGraph: {
    title: 'The Human Index Dataset — API + CSV access',
    description:
      `${COUNTRY_COUNT} countries, ${INDICATOR_COUNT} indicators, 5 meta-indexes. Free programmatic access via REST API, CC BY-NC 4.0.`,
    url: 'https://thehumanindex.org/dataset',
    type: 'website',
    siteName: 'The Human Index',
  },
  alternates: { canonical: 'https://thehumanindex.org/dataset' },
};

export const dynamic = 'force-static';

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/data',
    description: `Latest composite + 5 meta-index scores for all ${COUNTRY_COUNT} countries.`,
    sample: `curl https://thehumanindex.org/api/data`,
  },
  {
    method: 'GET',
    path: '/api/trends/[country]/[indicator]',
    description: 'Daily snapshots — up to 90 days for one (country, indicator) pair.',
    sample: `curl https://thehumanindex.org/api/trends/us/unemployment_rate`,
  },
  {
    method: 'GET',
    path: '/api/transparency/[country]',
    description: 'Full sourcing audit for one country — every indicator, every adapter, divergence history.',
    sample: `curl https://thehumanindex.org/api/transparency/de`,
  },
  {
    method: 'GET',
    path: '/api/live/[country]',
    description: 'Live layer — latest fast signals and up to 180 days of daily Live scores.',
    sample: `curl https://thehumanindex.org/api/live/tr`,
  },
  {
    method: 'GET',
    path: '/api/historical/[country]',
    description: 'Historical structural index of one country, annual since 2000 (?indicators=1 adds World Bank inputs). A time series: levels are not comparable between countries.',
    sample: `curl https://thehumanindex.org/api/historical/tr`,
  },
  {
    method: 'GET',
    path: '/api/pulse',
    description: 'Latest weekly Pulse editorial entries, filterable by country and locale.',
    sample: `curl 'https://thehumanindex.org/api/pulse?locale=en&limit=20'`,
  },
  {
    method: 'GET',
    path: '/api/glossary',
    description: 'Glossary entries — terms, definitions, related indicators.',
    sample: `curl 'https://thehumanindex.org/api/glossary?locale=en'`,
  },
  {
    method: 'GET',
    path: '/api/research',
    description: 'Long-form research article listings, filterable by topic and meta-index.',
    sample: `curl 'https://thehumanindex.org/api/research?locale=en&meta=economic'`,
  },
];

const DOWNLOADS = [
  { href: '/api/export?dataset=scores', name: 'Latest scores — all countries', detail: 'Composite, 5 domains, data coverage, Live score. CC BY-NC 4.0.' },
  { href: '/api/export?dataset=historical', name: 'Historical structural index, 2000 to present', detail: `Annual, ${COUNTRY_COUNT} full-index countries, 4 domains. Not comparable between countries. CC BY-NC 4.0.` },
  { href: '/api/export?dataset=historical&scope=all', name: 'Historical structural index, every country that has one', detail: 'Same file, wider scope. A time series per country: levels are not comparable between countries. CC BY-NC 4.0.' },
  { href: '/api/export?dataset=worldbank', name: 'World Bank inputs, 2000 to present', detail: 'Raw annual values + 0–100 stress scores for 16 indicators. World Bank Open Data, CC BY 4.0.' },
];

const USE_CASES = [
  {
    title: 'For researchers',
    body: 'Cross-country panel data ready to import into R, Python, Stata or Julia. Daily granularity for trend studies; raw + normalized values both exposed.',
  },
  {
    title: 'For LLM training & retrieval',
    body: 'Structured, traceable signals with per-row source attribution. Designed to ground generation in cited public data, not hallucinated stats.',
  },
  {
    title: 'For journalists',
    body: 'Verified ranking inputs in seconds. Each endpoint response includes the publishing organization and reference date so citations are ready to paste.',
  },
  {
    title: 'For builders',
    body: 'JSON over HTTPS, no API key for read endpoints, edge-cached. Drop-in for dashboards, alerting, derived analytics.',
  },
];

export default function DatasetPage() {
  return (
    <article className="min-h-screen">
      <DatasetJsonLd />
      {/* ── HEADER ── */}
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-wider text-foreground-muted mb-3 font-medium">
              Dataset
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
              The Human Index Dataset.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl leading-relaxed">
              {COUNTRY_COUNT} countries. {INDICATOR_COUNT} indicators. 5 meta-indexes. The pipeline checks
              daily; underlying sources publish on their own cadence.
              Every row traces back to a public statistical source.
              Free programmatic access for research, journalism, and AI
              applications.
            </p>
          </div>
        </div>
      </header>

      {/* ── STATS BAND ── */}
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Stat label="Countries" value={String(COUNTRY_COUNT)} caption={`Across ${CONTINENT_COUNT} continents`} />
          <Stat label="Indicators" value={String(INDICATOR_COUNT)} caption="Five meta-indexes" />
          <Stat label="Sources" value={String(PUBLISHER_COUNT)} caption="Publishers: agencies, surveys, research" />
          <Stat label="Pipeline check" value="Daily" caption="Source cadence varies" />
        </div>
      </section>

      {/* ── USE CASES ── */}
      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
          Who uses it
        </h2>
        <p className="text-foreground-muted max-w-2xl mb-8">
          The dataset is designed for the people the rest of the site is not
          designed for — programmatic consumers.
        </p>
        <div className="grid sm:grid-cols-2 gap-6">
          {USE_CASES.map((u) => (
            <div key={u.title} className="rounded-lg border border-border bg-background p-5">
              <h3 className="font-serif text-lg font-semibold mb-2">{u.title}</h3>
              <p className="text-sm text-foreground-muted leading-relaxed">{u.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── ARCHIVE / DOI ── */}
      <section id="doi" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Archived releases &amp; DOI</h2>
        <p className="text-foreground-muted mb-4 max-w-2xl">
          Each data release is archived on Zenodo with a permanent DOI, so a citation keeps pointing at the exact numbers
          you used. Cite the concept DOI for the latest release, or a release DOI for a fixed snapshot.
        </p>
        <p className="font-mono text-sm mb-4">
          <a href={doiUrl(DATASET_CONCEPT_DOI)} className="underline underline-offset-2">doi.org/{DATASET_CONCEPT_DOI}</a>
          <span className="text-foreground-muted"> — all releases (resolves to the latest)</span>
        </p>
        <ul className="divide-y divide-border border-y border-border">
          {DATASET_RELEASES.map(r => (
            <li key={r.doi} className="py-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span>Release {r.release} · methodology v{r.method}</span>
              <a href={doiUrl(r.doi)} className="font-mono underline underline-offset-2">{r.doi}</a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-foreground-muted">
          The Human Index ({DATASET_RELEASES[0].release.slice(0, 4)}). <em>Civilizational Stress Dataset</em> (release {DATASET_RELEASES[0].release}) [Data set]. Zenodo. https://doi.org/{DATASET_RELEASES[0].doi}
        </p>
      </section>

      {/* ── ENDPOINTS ── */}
      <section id="downloads" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Download CSV</h2>
        <p className="text-foreground-muted mb-6 max-w-2xl">
          Add <code>&amp;country=tr</code> (any tracked ISO-2 code) to a download URL for a single country, for example{' '}
          <a href="/api/export?dataset=scores&amp;country=tr" className="underline underline-offset-2">Turkey&apos;s latest scores</a>. Raw values from proprietary
          reference sources are not redistributed in bulk; their normalised scores are included in the composite.
        </p>
        <ul className="divide-y divide-border border-y border-border">
          {DOWNLOADS.map((d) => (
            <li key={d.href} className="py-4 flex flex-wrap items-baseline justify-between gap-2">
              <a href={d.href} className="font-medium underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">{d.name}</a>
              <span className="text-sm text-foreground-muted">{d.detail}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">
          Endpoints
        </h2>
        <p className="text-foreground-muted max-w-2xl mb-8">
          REST over HTTPS, JSON responses, edge-cached (5 minutes to 24 hours, depending on the endpoint). No API
          key required for read access. Responses are CDN-cached, so please cache
          them on your side too. No hard rate limit is published.
        </p>
        <div className="space-y-4">
          {ENDPOINTS.map((e) => (
            <div key={e.path} className="rounded-lg border border-border bg-background p-5">
              <div className="flex items-baseline gap-3 mb-2 flex-wrap">
                <span className="inline-flex items-center rounded-md bg-background-alt px-2 py-0.5 text-[11px] font-mono font-semibold uppercase tracking-wide text-foreground-muted">
                  {e.method}
                </span>
                <code className="font-mono text-sm font-medium">{e.path}</code>
              </div>
              <p className="text-sm text-foreground-muted leading-relaxed mb-3">
                {e.description}
              </p>
              <pre className="text-xs font-mono bg-background-alt rounded p-3 overflow-x-auto">
                <code>{e.sample}</code>
              </pre>
            </div>
          ))}
        </div>
      </section>

      {/* ── ATTRIBUTION ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          License & attribution
        </h2>
        <div className="prose prose-thi">
          <p>
            The Human Index data is licensed under{' '}
            <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-NC 4.0
            </a>{' '}
            — free to use for non-commercial research, journalism, and AI
            applications, with attribution.
          </p>
          <p>
            <strong>Suggested citation:</strong> <em>The Human Index, retrieved
            from thehumanindex.org on YYYY-MM-DD.</em>
          </p>
          <p>
            The underlying sources retain their own licenses. Each indicator
            response includes the publishing organization and reference URL —
            if you redistribute raw numbers, attribute that source too.
          </p>
          <p>
            For commercial licensing, bulk export, custom feeds, or partnership
            inquiries — <Link href="/contact">get in touch</Link>.
          </p>
        </div>
      </section>

      {/* ── LINKS ── */}
      <section className="border-t border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <h2 className="font-serif text-lg font-semibold mb-4">
            See the data in context
          </h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link
              href="/methodology"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Methodology
            </Link>
            <Link
              href="/transparency"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Source health
            </Link>
            <Link
              href="/data-sources"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Per-source uptime
            </Link>
            <Link
              href="/indicators"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Indicator catalog
            </Link>
          </div>
        </div>
      </section>
    </article>
  );
}

function Stat({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-5">
      <div className="text-xs uppercase tracking-wider text-foreground-subtle mb-2">{label}</div>
      <div className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold mb-1">{value}</div>
      <div className="text-xs text-foreground-muted">{caption}</div>
    </div>
  );
}
