import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { renderMarkdown } from '@/lib/ui/markdown';
import { getActiveLocale } from '@/lib/ui/locale';
import { coveredWeek, dedupePulses, pulseDateLabel, pulseSortDate } from '@/lib/pulse/weeks';
import { pulseScoreNote, shortDateUTC } from '@/lib/pulse/scoreNote';
import { NewsletterCTA } from '@/components/ui/NewsletterCTA';
import { ShareButton } from '@/components/ui/ShareButton';
import { ShareCardButton } from '@/components/share-card/ShareCardButton';
import { bandFor, BAND_LABELS } from '@/lib/ui/tokens';
import { ArticleJsonLd, BreadcrumbJsonLd } from '@/components/JsonLd';

// ISR: content is English-only (getActiveLocale() is pinned), so nothing here
// depends on the request. Cached pages answer crawlers in ~100ms instead of 1.5-2s.
export const revalidate = 604800; // weekly: published text does not change (Active CPU budget)

// No build-time params: each page is rendered on first hit, then cached.
export async function generateStaticParams() {
  return [];
}

interface PulseRow {
  id: string;
  slug: string;
  country_code: string;
  locale: string;
  type: string;
  title: string;
  body_markdown: string;
  published_at: string;
}

interface CountryRow {
  code: string;
  name: string;
  flag_emoji: string | null;
}

interface RelatedRow {
  slug: string;
  title: string;
  published_at: string;
  country_code: string;
}

async function loadPulse(slug: string, locale: string) {
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!sbUrl || !sbKey) {
    return { pulse: null, country: null, related: [] as RelatedRow[] };
  }
  const sb = createClient(sbUrl, sbKey);

  // Try requested locale first
  let res = await sb
    .from('commentary')
    .select('id, slug, country_code, locale, type, title, body_markdown, published_at')
    .eq('slug', slug)
    .eq('locale', locale)
    .maybeSingle();

  if (!res.data && locale !== 'en') {
    // Fallback to English version of the same slug
    res = await sb
      .from('commentary')
      .select('id, slug, country_code, locale, type, title, body_markdown, published_at')
      .eq('slug', slug)
      .eq('locale', 'en')
      .maybeSingle();
  }

  // Transient failure → throw so ISR keeps the last good page instead of
  // caching a 404. PGRST116 (no single row) is a genuine not-found.
  if (res.error && res.error.code !== 'PGRST116') {
    throw new Error(`pulse lookup failed: ${res.error.message}`);
  }

  const pulse = res.data as PulseRow | null;
  if (!pulse) return { pulse: null, country: null, related: [] as RelatedRow[] };

  // Country meta
  let country: CountryRow | null = null;
  if (pulse.country_code && pulse.country_code !== 'global') {
    const cRes = await sb
      .from('countries')
      .select('code, name, flag_emoji')
      .eq('code', pulse.country_code)
      .maybeSingle();
    country = cRes.data as CountryRow | null;
  }

  // Related: 3 other pulses (same locale, same country if applicable, exclude self)
  const relRes = await sb
    .from('commentary')
    .select('slug, title, published_at, country_code')
    .eq('type', 'weekly_pulse')
    .eq('locale', pulse.locale)
    .eq('country_code', pulse.country_code)
    .neq('slug', slug)
    .order('published_at', { ascending: false })
    .limit(24);

  // Live composite score for this Pulse's country — used to surface drift
  // between the score quoted in the article (a snapshot at publish time) and
  // the current ranking. Skip for 'global' Pulses which don't have a single
  // composite to compare against.
  let liveComposite: number | null = null;
  let liveComputedAt: string | null = null;
  if (pulse.country_code && pulse.country_code !== 'global') {
    try {
      const liveRes = await sb
        .from('v_country_latest_composite')
        .select('score_value, computed_at')
        .eq('country_code', pulse.country_code)
        .maybeSingle();
      const live = liveRes.data as { score_value: number; computed_at: string } | null;
      liveComposite = typeof live?.score_value === 'number' ? live.score_value : null;
      liveComputedAt = live?.computed_at ?? null;
    } catch {
      liveComposite = null;
    }
  }

  return {
    pulse,
    country,
    related: dedupePulses([pulse, ...((relRes.data ?? []) as RelatedRow[])])
      .filter((r) => r.slug !== pulse.slug && (!coveredWeek(r) || coveredWeek(r) !== coveredWeek(pulse)))
      .slice(0, 3),
    liveComposite,
    liveComputedAt,
  };
}

function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function approximateReadingMinutes(body: string): number {
  const words = body.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 220));
}

export default async function PulseReaderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale = await getActiveLocale();
  const { pulse, country, related, liveComposite, liveComputedAt } = await loadPulse(slug, locale);

  if (!pulse) notFound();

  const fallbackUsed = pulse.locale !== locale;
  const html = renderMarkdown(pulse.body_markdown);
  const readingMin = approximateReadingMinutes(pulse.body_markdown);
  const liveBand = bandFor(liveComposite);
  const liveBandLabel = liveBand ? BAND_LABELS[liveBand] : null;
  // Written under an older methodology: one note replaces the live strip.
  const scoreNote = pulseScoreNote(pulse.published_at, { score: liveComposite ?? null, computedAt: liveComputedAt ?? null });
  const showLiveStrip = !scoreNote && country != null && liveComposite != null && liveBand != null;

  const excerpt = pulse.body_markdown ? pulse.body_markdown.replace(/[#*_>`\[\]()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '';

  return (
    <article className="min-h-screen">
      <ArticleJsonLd
        title={pulse.title}
        description={excerpt}
        slug={pulse.slug}
        publishedAt={pulse.published_at}
      />
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', url: 'https://thehumanindex.org' },
          { name: 'Pulse', url: 'https://thehumanindex.org/pulse' },
          { name: pulse.title, url: `https://thehumanindex.org/pulse/${pulse.slug}` },
        ]}
      />
      {/* ── HEADER ── */}
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="mb-6 text-xs uppercase tracking-wider text-foreground-muted font-medium">
            <Link href="/pulse" className="hover:text-foreground transition-colors">
              ← Weekly Pulse
            </Link>
          </div>

          {/* Country chip */}
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-foreground-subtle mb-4">
            {country ? (
              <>
                <span className="text-base" aria-hidden="true">
                  {country.flag_emoji ?? '🌐'}
                </span>
                <Link
                  href={`/country/${country.code.toLowerCase()}`}
                  className="hover:text-foreground transition-colors"
                >
                  {country.name}
                </Link>
              </>
            ) : pulse.country_code === 'global' ? (
              <>
                <span className="text-base" aria-hidden="true">🌐</span>
                <span>Global</span>
              </>
            ) : (
              <span>{pulse.country_code}</span>
            )}
            <span aria-hidden="true">·</span>
            <span>Weekly Pulse</span>
          </div>

          {/* Title */}
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
            {pulse.title}
          </h1>

          {/* Byline */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-foreground-muted">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <time dateTime={pulse.published_at} className="tabular-nums">
                {formatLongDate(pulse.published_at)}
              </time>
              {coveredWeek(pulse) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Covers the {pulseDateLabel(pulse).replace('Week', 'week')}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{readingMin} min read</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
            <ShareCardButton
              image={`/share/pulse/${pulse.slug}`}
              page={`/pulse/${pulse.slug}`}
              title="Share this Pulse"
              kind="pulse"
              id={pulse.slug}
              fileStem="pulse"
            />
            <ShareButton
              url={`/pulse/${pulse.slug}`}
              title={pulse.title}
              text={`${pulse.title} — The Human Index`}
              surface="pulse_reader"
              variant="full"
            />
            </div>
          </div>
        </div>
      </header>

      {/* ── BODY ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Snapshot drift note — every Pulse quotes the composite at publish
            time, but the underlying pipeline keeps moving. Surface the
            current live score so readers can never be misled by editorial
            sticking to a stale number. */}
        {scoreNote && (
          <p className="mb-6 border-l-2 border-border pl-3 text-sm text-foreground-muted text-pretty">
            {scoreNote}{' '}
            <Link href="/changelog" className="underline underline-offset-2">What changed</Link>
            {country && (
              <>
                {' · '}
                <Link href={`/country/${country.code.toLowerCase()}`} className="underline underline-offset-2">{country.name} today</Link>
              </>
            )}
          </p>
        )}
        {showLiveStrip && (
          <aside
            className="mb-8 rounded-lg border border-border bg-background-alt/40 px-4 py-3 text-sm text-foreground-muted flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2"
            aria-label="Live composite drift"
          >
            <div>
              <strong className="text-foreground font-medium">
                This Pulse reflects {country?.name ?? 'the country'}&apos;s reading {coveredWeek(pulse) ? 'for the' : 'on'}{' '}
                {pulseDateLabel(pulse).replace('Week', 'week')}.
              </strong>{' '}
              The pipeline keeps moving — current composite is shown on the right.
            </div>
            <div className="flex items-baseline gap-2 shrink-0">
              <span className="text-xs uppercase tracking-wider text-foreground-subtle">
                {liveComputedAt ? `As of ${shortDateUTC(liveComputedAt)}` : 'Latest'}
              </span>
              <span
                className="font-mono tabular-nums text-lg font-semibold"
                style={{ color: liveBand ? `var(--band-${liveBand})` : undefined }}
              >
                {liveComposite!.toFixed(1)}
              </span>
              <span className="text-xs text-foreground-muted">
                {liveBandLabel}
              </span>
              {country && (
                <Link
                  href={`/country/${country.code.toLowerCase()}`}
                  className="text-xs underline underline-offset-2 decoration-foreground-subtle/40 hover:text-foreground ml-1"
                >
                  country page →
                </Link>
              )}
            </div>
          </aside>
        )}
        <p className="mb-6 text-xs text-foreground-subtle">
          Drafted with AI from The Human Index dataset. Numbers are a snapshot at publication; spot an error?{' '}
          <Link href="/contact" className="underline underline-offset-2">Tell us</Link>.
        </p>
        <div
          className="prose prose-thi"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </section>

      {/* ── NEWSLETTER (inline variant) ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 pb-4">
        <NewsletterCTA variant="inline" />
      </section>

      {/* ── RELATED ── */}
      {related.length > 0 && (
        <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold mb-6">
            More from {country?.name ?? (pulse.country_code === 'global' ? 'Global' : pulse.country_code)}
          </h2>
          <ul className="divide-y divide-border border-y border-border">
            {related.map((r) => (
              <li key={r.slug}>
                <Link
                  href={`/pulse/${r.slug}`}
                  className="flex items-center justify-between gap-4 py-4 group hover:bg-background-alt/40 -mx-4 px-4 rounded transition-colors"
                >
                  <span className="font-serif text-lg leading-snug font-medium group-hover:underline decoration-foreground-subtle/40 underline-offset-2">
                    {r.title}
                  </span>
                  <time
                    dateTime={pulseSortDate(r)}
                    className="text-xs text-foreground-subtle tabular-nums shrink-0"
                  >
                    {pulseDateLabel(r)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── BACK TO LIST ── */}
      <section className="max-w-prose-wide mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-border">
        <Link
          href="/pulse"
          className="inline-flex items-center gap-2 text-sm text-foreground-muted hover:text-foreground"
        >
          ← All Pulses
        </Link>
      </section>
    </article>
  );
}
