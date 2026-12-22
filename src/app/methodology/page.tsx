import Link from 'next/link';
import { MetaCategoryBadge } from '@/components/ui/MetaCategoryBadge';
import { StressBand } from '@/components/ui/StressBand';
import {
  META_INDEXES,
  META_LABELS,
  META_WEIGHT,
  BAND_LABELS,
  type StressBand as Band,
} from '@/lib/ui/tokens';
import { FAQPageJsonLd } from '@/components/JsonLd';
import { COUNTRY_COUNT, INDICATOR_COUNT } from '@/lib/siteFacts';
import { DOMAIN_INPUTS, HSI_INPUTS_TOTAL, MIN_INPUTS } from '@/lib/history/coverage';
import { FULL_INDEX_CODES } from '@/lib/history/universe';

export const dynamic = 'force-static';

const BAND_BOUNDS: { band: Band; min: number; max: number; description: string }[] = [
  { band: 'low',      min: 0,  max: 25, description: 'Functional society — stressors present but bounded' },
  { band: 'moderate', min: 25.1, max: 45, description: 'Strain visible in headline indicators' },
  { band: 'elevated', min: 45.1, max: 65, description: 'Recurring strain across multiple meta-indexes' },
  { band: 'high',     min: 65.1, max: 80, description: 'Acute stress; institutional buffer eroding' },
  { band: 'critical', min: 80.1, max: 100, description: 'Sustained crisis-level signals' },
];

const FRESHNESS_TIERS = [
  { tier: 'Fresh',      window: 'within 2 years',  status: 'Counts at full weight' },
  { tier: 'Aging',      window: '2 to 3 years',    status: 'Counts at full weight, visibly tagged' },
  { tier: 'Stale',      window: '3 to 5 years',    status: 'Counts at half weight + warning' },
  { tier: 'Very stale', window: 'over 5 years',    status: 'Shown, excluded from scores' },
];

const CONFIDENCE_TIERS = [
  { tier: 'Verified', when: 'Filed with a regulator or official statistical agency (World Bank, Eurostat, IMF, OECD; for the layoff feed: SEC EDGAR, WARN notices)' },
  { tier: 'Reported', when: 'Wire service or established news outlet, single source' },
  { tier: 'Rumored',  when: 'Tracked but not shown until corroborated' },
];

export const metadata = {
  title: 'Methodology — How the composite is computed',
  description:
    `How The Human Index turns ${INDICATOR_COUNT} indicators across ${COUNTRY_COUNT} countries into a single composite stress score. Sources, normalization, weights, fallback chain, freshness tiers, confidence tiers — all of it.`,
  alternates: { canonical: 'https://thehumanindex.org/methodology' },
  openGraph: {
    title: 'Methodology — How the composite is computed',
    description:
      'The formula, the normalization, the weights, the freshness tiers, the fallback chain. Every choice we made, in the open.',
    url: 'https://thehumanindex.org/methodology',
    type: 'website',
    siteName: 'The Human Index',
  },
};

function weightRationale(meta: string): string {
  switch (meta) {
    case 'economic':
      return 'Felt first — income, jobs, housing are the most immediate pressure surface.';
    case 'social':
      return 'Sustained communal trust and cohesion underpin every other meta.';
    case 'mental':
      return 'Population-level mental load — depression, anxiety, suicide, daily stress — measured separately from economic stress.';
    case 'technological':
      return 'Time spent online and unease about AI. Base weight 20%, halved until the domain has at least three sourced indicators: it has two, and both come from online surveys.';
    case 'environmental':
      return 'Accumulates over decades; lowest base weight (15%) because year-on-year movement is slow.';
    default:
      return '';
  }
}

const FAQ_ITEMS = [
  {
    question: 'What is The Human Index composite score?',
    answer:
      'A 0-100 stress score per country, computed as the weighted average of five meta-indexes (economic, social, mental, technological, environmental), each built from normalized indicators sourced from official statistics and published surveys.',
  },
  {
    question: 'What do the score bands mean?',
    answer: BAND_BOUNDS.map((b) => `${b.min}-${b.max} ${BAND_LABELS[b.band]}: ${b.description}`).join('. ') + '.',
  },
  {
    question: 'How fresh is the data?',
    answer:
      'The pipeline re-checks sources daily. Each data point carries a freshness tier: fresh (within 2 years) counts at full weight; aging (2-3 years) is tagged; stale (3-5 years) counts at half weight with a warning; very stale (5+ years) is shown for reference but excluded from scores until refreshed. Forecasts and projections are never used — only completed observation periods.',
  },
  {
    question: 'How are indicators normalized?',
    answer:
      'Each raw value is mapped onto a 0-100 stress scale between documented low/high bounds specific to that indicator, inverting where a higher raw value means less stress. The bounds and direction are published for every indicator.',
  },
  {
    question: 'Can I use the data?',
    answer:
      'Yes — the dataset is open under CC BY-NC 4.0 (non-commercial, with attribution). Machine-readable access is available via the public API and the dataset page. Cite "The Human Index (thehumanindex.org)".',
  },
];

export default function MethodologyPage() {
  return (
    <article className="min-h-screen">
      <FAQPageJsonLd questions={FAQ_ITEMS} />
      {/* ── HEADER ── */}
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs uppercase tracking-wider text-foreground-muted mb-3 font-medium">
            Methodology
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
            How we compute civilizational stress.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl leading-relaxed">
            Every score is the output of a published formula running over
            sourced indicators. Below is the formula, the inputs, and the
            choices we made — including the ones that could reasonably go
            another way.
          </p>
        </div>
      </header>

      {/* ── SHAPE OF THE INDEX ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          The shape of the index
        </h2>
        <div className="prose prose-thi">
          <p>
            For every country we track, on every cron run, the system produces:
          </p>
          <ul>
            <li>A normalized score for each of up to <strong>{INDICATOR_COUNT} indicators</strong> on a 0–100 stress scale (lower means less stress).</li>
            <li>A score for each of <strong>5 meta-indexes</strong>, averaged from its constituent indicators.</li>
            <li>One <strong>composite</strong> score per country, a weighted average of the 5 meta-indexes.</li>
          </ul>
          <p>
            Everything else on the site — Pulse, Research, Glossary, Country
            detail pages — reads from those three layers.
          </p>
        </div>
      </section>

      {/* ── FORMULA ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          The composite formula
        </h2>
        <p className="text-foreground-muted mb-8 leading-relaxed">
          The composite is a weighted average of the five meta-indexes. The
          weights below were chosen to reflect how immediately each domain
          shows up in daily life — economic stress hits first, environmental
          stress accumulates last. Base weights are 25/20/20/20/15. The
          technological domain counts at half weight until it has at least three
          sourced indicators (<a href="#technological" className="underline underline-offset-2">why</a>),
          and the other four are rescaled to keep the total at 100%.
        </p>

        <div className="rounded-lg border border-border bg-background-alt/30 p-6 mb-6">
          <code className="block font-mono text-sm text-foreground-muted">
            composite = {META_INDEXES.map((m) => `${META_WEIGHT[m].toFixed(2)}·${m}`).join(' + ')}
          </code>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
                <th className="text-left py-3 pr-3 font-medium">Meta-index</th>
                <th className="text-right py-3 pr-3 font-medium">Weight</th>
                <th className="text-left py-3 pr-3 font-medium">Why this weight</th>
              </tr>
            </thead>
            <tbody>
              {META_INDEXES.map((m) => (
                <tr key={m} className="border-b border-border">
                  <td className="py-3 pr-3">
                    <MetaCategoryBadge meta={m} variant="dot" size="md" />
                  </td>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold">
                    {Math.round(META_WEIGHT[m] * 100)}%
                  </td>
                  <td className="py-3 pr-3 text-foreground-muted">
                    {weightRationale(m)}
                  </td>
                </tr>
              ))}
              <tr className="border-b border-border-strong">
                <td className="py-3 pr-3 font-medium">Total</td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold">
                  100%
                </td>
                <td className="py-3 pr-3" />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* ── TECHNOLOGICAL DOMAIN ── */}
      <section id="technological" className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          What the technological domain measures
        </h2>
        <div className="prose prose-thi">
          <ul>
            <li><strong>Daily time online</strong>: average hours per day among internet users aged 16 and over (DataReportal Digital 2025). 3 hours scores 0, 10 hours scores 100.</li>
            <li><strong>Nervousness about AI</strong>: share of online adults who agree that products and services using artificial intelligence make them nervous (<a href="https://www.ipsos.com/sites/default/files/ct/news/documents/2026-06/Ipsos-AI-Monitor-2026.pdf" target="_blank" rel="noopener noreferrer">Ipsos AI Monitor 2026</a>, March–April 2026). 20% scores 0, 80% scores 100.</li>
          </ul>
          <p>
            More nervousness counts as more stress because the question asks people directly how the technology
            makes them feel. We do not count internet access or AI adoption as stress.
          </p>
          <p>
            The domain counts at half its base weight ({Math.round(META_WEIGHT.technological * 100)}% of the composite after rescaling)
            until it has at least three indicators. Version 2.4 added the second one and left the weight unchanged, because of the limits below.
          </p>
          <p>Known limits:</p>
          <ul>
            <li>Ipsos did not survey Norway, Switzerland or the UAE in 2026. Their technological score rests on time online alone.</li>
            <li>Ipsos says its samples in Brazil, India, Israel, Mexico, Singapore, South Africa and Türkiye are more urban, educated or affluent than the population. The margin of error is about 3.5 to 5 points per country.</li>
            <li>Nervousness runs high in English-speaking countries. Part of that may be how people answer surveys rather than how much pressure they are under.</li>
            <li>Neither indicator measures jobs lost to automation, online fraud or problematic device use.</li>
          </ul>
        </div>
      </section>

      {/* ── INDICATOR NORMALIZATION ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          From raw measurement to stress score
        </h2>
        <div className="prose prose-thi">
          <p>
            Each indicator has its own native unit — Gini coefficient, GDP per
            capita, temperature anomaly °C, suicide rate per 100k. To make them
            comparable, we map each to a 0–100 stress scale using fixed bounds
            that are documented in the source code per indicator.
          </p>
          <ul>
            <li>
              <strong>Stress-positive indicators</strong> (higher = worse, e.g.
              unemployment, homicide rate, temperature anomaly): mapped linearly
              between a low-stress bound and a high-stress bound.
            </li>
            <li>
              <strong>Stress-negative indicators</strong> (higher = better, e.g.
              life expectancy, life satisfaction): inverted so the resulting
              score still aligns with the stress direction.
            </li>
            <li>
              Bounds are reviewed periodically as part of the normalization
              sanity sweep audits.
            </li>
          </ul>
        </div>
      </section>

      {/* ── BAND THRESHOLDS ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          Stress bands
        </h2>
        <p className="text-foreground-muted mb-8 leading-relaxed">
          Score bands convert continuous numbers into editorial categories.
          The thresholds are fixed, not relative: a country&apos;s band depends only
          on its own score. Most tracked countries currently sit in the lower
          bands; high and critical are reserved for genuinely uncommon
          situations.
        </p>

        <ul className="divide-y divide-border border-y border-border">
          {BAND_BOUNDS.map((b) => (
            <li key={b.band} className="py-4 flex items-center gap-4 flex-wrap">
              <div className="w-28 shrink-0">
                <StressBand band={b.band} score={null} showScore={false} variant="pill" size="md" />
              </div>
              <div className="font-mono tabular-nums text-sm text-foreground-muted w-20 shrink-0">
                {b.min} – {b.max}
              </div>
              <div className="flex-1 text-sm text-foreground-muted">
                {b.description}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── FRESHNESS + CONFIDENCE ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          Freshness and confidence
        </h2>
        <p className="text-foreground-muted mb-8 leading-relaxed">
          Not all data points are equal. Two visible signals tell you how much
          to trust any given number on the site.
        </p>

        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <h3 className="font-serif text-lg font-semibold mb-3">
              Freshness
            </h3>
            <p className="text-sm text-foreground-muted mb-4">
              How recently the underlying observation was made.
            </p>
            <ul className="space-y-3 text-sm">
              {FRESHNESS_TIERS.map((t) => (
                <li key={t.tier}>
                  <span className="font-mono text-xs uppercase tracking-wide text-foreground">
                    {t.tier}
                  </span>
                  <span className="text-foreground-muted"> — {t.window}.</span>
                  <span className="text-foreground-subtle"> {t.status}.</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-lg font-semibold mb-3">
              Confidence
            </h3>
            <p className="text-sm text-foreground-muted mb-4">
              Where the data point came from determines how it is used.
            </p>
            <ul className="space-y-3 text-sm">
              {CONFIDENCE_TIERS.map((t) => (
                <li key={t.tier}>
                  <span className="font-mono text-xs uppercase tracking-wide text-foreground">
                    {t.tier}
                  </span>
                  <span className="text-foreground-muted"> — {t.when}.</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── FALLBACK CHAIN ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          When multiple sources publish the same indicator
        </h2>
        <div className="prose prose-thi">
          <p>
            For indicators with more than one independent source (e.g. unemployment
            from Eurostat and the World Bank, government debt from IMF WEO and the
            earlier hand-entered IMF values, temperature from ERA5 and Berkeley
            Earth), the orchestrator does three things on every cron run:
          </p>
          <ol>
            <li>
              <strong>Compare</strong> the latest reading from each adapter. If
              they agree within a per-indicator threshold, the primary source
              wins.
            </li>
            <li>
              <strong>Flag</strong> any divergence that exceeds the threshold.
              The divergence is recorded and visible on{' '}
              <Link href="/transparency">the transparency dashboard</Link> —
              we never silently pick a side without leaving a record.
            </li>
            <li>
              <strong>Fall back</strong> to the next available source if the
              primary fails, so the country&apos;s composite continues to update
              even during an outage.
            </li>
          </ol>
        </div>
      </section>

      {/* ── LIVE LAYER ── */}
      <section id="live-layer" className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          The Live layer — what changed recently
        </h2>
        <div className="prose prose-thi">
          <p>
            Most composite indicators are published once a year, so the composite
            barely moves week to week. That is honest, but it hides what is changing
            now. The Live layer is a separate, faster score built from signals that
            update monthly or daily. It is shown next to the composite, not mixed into it.
          </p>
          <h3>Signals</h3>
          <ul>
            <li><strong>Unemployment</strong> — 6-month change in the monthly rate (pp). OECD Infra-annual Labour Statistics; Eurostat <code>une_rt_m</code> as fallback.</li>
            <li><strong>Inflation</strong> — 6-month change in year-on-year consumer price inflation (pp). Eurostat HICP (<code>prc_hicp_minr</code>) for European countries, OECD CPI elsewhere.</li>
            <li><strong>Currency</strong> — ~3-month (63 business days) percent change of the local currency per US dollar, from ECB reference rates. Not computed for the US (reserve currency), Argentina (no ECB rate since 2020) or the UAE (USD peg).</li>
            <li><strong>Job postings</strong> — 90-day percent change in the Indeed Job Postings Index (Indeed Hiring Lab, CC BY 4.0). Falling postings count as stress. Nine countries.</li>
            <li><strong>Geopolitical risk</strong> — country Geopolitical Risk index (Caldara &amp; Iacoviello; share of newspaper articles on geopolitical tensions). We take the 3-month average, on a log scale, and score its 3-month change. 22 countries. Weight 0.75.</li>
            <li><strong>Policy uncertainty</strong> — country Economic Policy Uncertainty index (Baker, Bloom &amp; Davis), same treatment. 14 countries; published with a ~3-month lag. Weight 0.75. Both are text-based measures of coverage, not official statistics.</li>
            <li><strong>Disasters</strong> — strongest GDACS alert (earthquake, cyclone, flood, volcano, wildfire) in the last 30 days, fading with age. No alert scores 50. Droughts are excluded: they are slow-onset and span dozens of countries for months. Half weight.</li>
          </ul>
          <h3>Scoring</h3>
          <p>
            Each signal is a <em>change</em>, not a level — levels already live in the
            composite. The change is scaled by how much that signal normally moves in
            that country: <code>score = 100 × Φ(change ÷ σ)</code>, where σ is a robust
            standard deviation (1.4826 × median absolute deviation) of the same change
            over the country&apos;s history (since 2010 for monthly data, 2015 for
            currencies, 2020 for job postings). No change scores 50; a one-σ
            deterioration scores 84; a one-σ improvement scores 16.
          </p>
          <p>
            A country&apos;s Live score is the weighted mean of its signals and needs at
            least two signals other than disasters; otherwise it is not shown. The
            headline number is a 7-day average. Stale inputs are dropped (monthly data
            older than ~5 months, daily data older than 10–21 days).
          </p>
          <h3>Limits</h3>
          <ul>
            <li>Live measures deterioration, not deviation from trend: a currency that keeps sliding keeps registering pressure.</li>
            <li>Coverage is uneven — some countries have four signals, some none. The number of signals is shown with every score.</li>
            <li>Monthly releases lag 1–2 months, so &ldquo;live&rdquo; means &ldquo;latest published&rdquo;, and the date of each input is shown.</li>
          </ul>
          <p>
            Data: <Link href="/api/live/us">/api/live/&#123;iso2&#125;</Link> and the <code>live</code> field in <Link href="/api/data">/api/data</Link>.
          </p>
        </div>
      </section>

      {/* ── HISTORICAL SERIES ── */}
      <section id="historical-series" className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          The historical series (since 2000)
        </h2>
        <div className="prose prose-thi">
          <p>
            The composite began in 2026, and about half of its indicators come from
            reports published once with no back series (Gallup, World Values Survey,
            World Happiness Report, DataReportal and others). We do not invent a past
            for them by holding today&apos;s values constant.
          </p>
          <p>
            Instead, the <strong>historical structural index</strong> is rebuilt for every
            year since 2000 from the indicators that have genuine annual histories at a
            single source — World Bank Open Data (unemployment, youth unemployment,
            inflation, GDP growth, Gini, fertility, adolescent fertility, age dependency,
            life expectancy, under-5 mortality, suicide, homicide, alcohol, CO₂ per capita,
            renewable energy share, PM2.5 air pollution). It uses the same normalisation bounds, within-domain
            weights and domain weights as the composite.
          </p>
          <ul>
            <li>For each year, each indicator takes its latest value published for that year or earlier, carried forward at full weight for up to 5 years and then dropped. This differs from the composite&apos;s stale-data decay on purpose: slow publishers (suicide and alcohol statistics lag 3–5 years) would otherwise fade out at the end of the series and fake a recent improvement.</li>
            <li>The technological domain has no World Bank inputs, so the historical series averages the other four domains (weights rescaled).</li>
            <li>Because the inputs differ, the latest historical value will not equal the current composite. Read it for direction and turning points, not as the same number.</li>
            <li>World Bank revises past values; the series is rebuilt monthly, so history can shift slightly.</li>
          </ul>
          <p>
            Data: <Link href="/api/historical/us">/api/historical/&#123;iso2&#125;</Link> (add <code>?indicators=1</code> for the underlying observations).
          </p>
        </div>
      </section>

      {/* ── STRUCTURAL COVERAGE ── */}
      <section id="structural-coverage" className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          Structural index coverage
        </h2>
        <div className="prose prose-thi">
          <p>
            The site publishes two scores. The <strong>full index</strong> covers {FULL_INDEX_CODES.size} countries and draws on many sources,
            including surveys. The <strong>structural index</strong> is the historical series above, computed the same way for every country
            the World Bank data can support, those {FULL_INDEX_CODES.size} included. Countries with only the structural index are labelled so
            on their page, and the <Link href="/countries/structural">directory</Link> lists every country that has one.
          </p>
          <p>
            <strong>The structural index is published as a per-country time series only.</strong> It answers how a country has changed
            against its own past. It does not support comparisons between countries, so we publish no list ordered by it, no group
            averages and no stress bands for it. The reasons:
          </p>
          <ul>
            <li>The {HSI_INPUTS_TOTAL} series and their normalisation bounds were chosen for the {FULL_INDEX_CODES.size} full-index countries, most of them rich.</li>
            <li>Low birth rates count as stress and high ones do not, so countries with young populations start lower.</li>
            <li>Low CO₂ per head counts as low stress even where it reflects lack of energy, and the World Bank&apos;s renewable share includes traditional wood and charcoal.</li>
            <li>Suicide, homicide and alcohol figures are under-reported or modelled in many countries, which also reads as low stress.</li>
            <li>War, displacement and repression are not among the inputs and only show indirectly.</li>
          </ul>
          <p>
            Comparing a country with its own past removes much of this, but not all: when rising incomes replace fuelwood with fossil energy,
            for example, the environmental domain goes up. The input table on each country page shows what moved.
            Country comparisons and group averages on this site use the full index, for its {FULL_INDEX_CODES.size} countries only.
          </p>
          <p>A country gets a structural score for a year only if, within the 5-year carry-forward window:</p>
          <ul>
            <li>at least {MIN_INPUTS} of the {HSI_INPUTS_TOTAL} World Bank series have a value, and</li>
            <li>at least half of the series in each of the four domains have a value (economic {DOMAIN_INPUTS.economic}, social {DOMAIN_INPUTS.social}, mental {DOMAIN_INPUTS.mental}, environmental {DOMAIN_INPUTS.environmental} series).</li>
          </ul>
          <p>
            Countries below that line get no score and no page. Missing series are left out, never estimated or replaced by a neutral value,
            and the weights rescale over what remains. A domain with fewer than half of its series is shown as &ldquo;not enough data&rdquo;.
            Country names, regions and income groups follow the World Bank.
          </p>
          <p>How to read the change:</p>
          <ul>
            <li>When a series starts or stops being available, the score moves by itself. Each country page names those series and gives the change on the series available in both years.</li>
            <li>Values beyond a normalisation bound count as 0 or 100. An input at a bound cannot register further moves in that direction, and country pages flag it.</li>
            <li>That is why several high-fertility countries without homicide data have a social score of exactly 50.0: births per woman are at or beyond the lower bound (0), teenage births at or beyond the upper one (100), and 50 is their average, not a filled-in value.</li>
          </ul>
        </div>
      </section>

      {/* ── WHAT THIS IS NOT ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-4">
          What this is — and is not
        </h2>
        <div className="prose prose-thi">
          <p>
            The Human Index is a <strong>directional, peer-comparable</strong> stress
            scoreboard. It is intended for editorial framing, prioritization, and
            longitudinal comparison.
          </p>
          <p>
            It is <strong>not</strong> a clinical instrument, not a policy
            optimization target, not a substitute for the original sources. The
            absolute number means less than its movement over time and relative
            to peers.
          </p>
        </div>
      </section>

      {/* ── LINKS ── */}
      <section className="border-t border-border bg-background-alt/40">
        <div className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <h2 className="font-serif text-lg font-semibold mb-4">
            See it in the open
          </h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link
              href="/transparency"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Transparency dashboard
            </Link>
            <Link
              href="/data-sources"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Source health per source
            </Link>
            <Link
              href="/glossary"
              className="text-foreground-muted hover:text-foreground underline underline-offset-2 decoration-foreground-subtle/40"
            >
              Indicator glossary
            </Link>
          </div>
        </div>
      </section>

      {/* Suppress unused imports (Turkish band labels reserved) */}
      {void BAND_LABELS as unknown as null}
      {void META_LABELS as unknown as null}
    </article>
  );
}
