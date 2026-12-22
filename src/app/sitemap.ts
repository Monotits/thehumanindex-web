/**
 * Dynamic sitemap generation
 *
 * Pulls live content from Supabase and emits URLs across every locale.
 * Uses next-intl's as-needed prefix: English at /, others at /<locale>/.
 *
 * Coverage (current — kept tight to actual existing routes):
 *   - Static pages × LOCALES with hreflang alternates
 *   - Pulse pages: /pulse/<slug> for each commentary row (slug encodes country)
 *   - Glossary entries: /glossary/<slug> per (country, locale)
 *   - (Optional / probed) /research, /research/<slug> if pages exist
 *
 * Not yet listed (will turn on as UI ships them):
 *   - /country/<code>
 *   - /transparency/<code>
 *   - /trends/<country>/<indicator>
 *
 * Re-validated every hour. Stays well under sitemap protocol limits.
 */

import { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_LOCALE } from '@/i18n/config';

// Was force-dynamic (one function run + several Supabase queries per crawler
// hit), which counted against the Hobby CPU limit. Now cached 6h and also
// revalidated by the daily refresh-v2 cron, so new URLs still appear the same
// day. (2026-10-07 note: a stale CDN copy hid new pulses for two weeks — the
// on-demand revalidation below is what prevents that now.)
export const revalidate = 21600;

const BASE = 'https://thehumanindex.org';

interface MinGlossary {
  country_code: string;
  locale: string;
  slug: string;
  published_at: string;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // lastModified olarak "şu an" yerine günün tarihi kullanılıyor: sitemap
  // saatlik yeniden üretildiğinde her URL'nin lastmod'unun sahte biçimde
  // oynaması Google'ın sinyale güvenini aşındırıyor. Veri günde bir kez
  // (cron) tazelendiği için gün bazlı lastmod dürüst bir sinyal.
  const today = new Date().toISOString().split('T')[0];
  const out: MetadataRoute.Sitemap = [];

  // ── Static pages × locales with hreflang ──
  const staticPaths: Array<[
    string,
    MetadataRoute.Sitemap[0]['changeFrequency'],
    number,
  ]> = [
    ['/',              'daily',   1.0],
    ['/countries',     'daily',   0.95],
    ['/indicators',    'weekly',  0.9],
    ['/compare',       'weekly',  0.8],
    ['/top-10',        'weekly',  0.9],
    ['/groups',        'weekly',  0.75],
    ['/topics',        'weekly',  0.9],
    ['/dataset',       'monthly', 0.75],
    ['/pulse',         'weekly',  0.85],
    ['/research',      'weekly',  0.75],
    ['/glossary',      'weekly',  0.7],
    ['/transparency',  'weekly',  0.65],
    ['/data-sources',  'weekly',  0.6],
    ['/methodology',   'monthly', 0.7],
    ['/changelog',     'weekly',  0.5],
    ['/reports',       'monthly', 0.8],
    ['/about',         'monthly', 0.5],
    ['/contact',       'yearly',  0.3],
    ['/quiz',          'monthly', 0.65],
    ['/layoffs',       'daily',   0.7],
  ];

  // English-only after Faz 13 wind-down. The /tr, /de etc. prefixed
  // routes return 404 (no [locale] folder), so emitting them to Google
  // creates broken-link signals. Sticking to the canonical root path
  // for every static surface.
  for (const [path, changeFrequency, priority] of staticPaths) {
    out.push({
      url: `${BASE}${path}`,
      lastModified: today,
      changeFrequency,
      priority,
    });
  }

  // ── Monthly reports ──
  const { REPORTS } = await import('@/lib/reports');
  for (const rep of REPORTS) {
    out.push({ url: `${BASE}/reports/${rep.period}`, lastModified: rep.publishedAt, changeFrequency: 'yearly', priority: 0.7 });
  }

  // ── Quiz variant landing pages (statik katalog) ──
  const { QUIZ_VARIANTS } = await import('@/lib/ui/quiz-variants');
  for (const v of QUIZ_VARIANTS) {
    out.push({
      url: `${BASE}/quiz/${v.slug}`,
      changeFrequency: 'monthly',
      priority: 0.6,
    });
  }

  // ── Dynamic content from Supabase ──
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return out;

  const sb = createClient(supabaseUrl, anonKey);

  const [glossaryRes, countriesRes, indicatorsRes] = await Promise.all([
    sb
      .from('glossary_entries')
      .select('country_code,locale,slug,published_at')
      .eq('locale', 'en')
      .order('published_at', { ascending: false })
      .limit(1000),
    sb.from('countries').select('code').eq('active', true),
    sb.from('indicators').select('id').eq('active', true),
  ]);

  // ── Country detail pages (en only — locale routes come later) ──
  const countries = (countriesRes.data ?? []) as Array<{ code: string }>;
  for (const c of countries) {
    out.push({
      url: `${BASE}/country/${c.code.toLowerCase()}`,
      lastModified: today,
      changeFrequency: 'daily',
      priority: 0.9,
    });
  }

  // ── Country comparisons (every pair, canonical slug only) ──
  const { allPairSlugs } = await import('@/lib/compare/pairs');
  for (const slug of allPairSlugs(countries.map((c) => c.code))) {
    out.push({
      url: `${BASE}/compare/${slug}`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.6,
    });
  }

  // ── Structural index: rankings + structural-only countries (published scores only) ──
  const { loadStructuralSnapshot, publishedRegions } = await import('@/lib/history/structural');
  const structural = await loadStructuralSnapshot().catch(() => null);
  if (structural) {
    const paths = ['/countries/structural', ...publishedRegions(structural).map(r => `/countries/structural/${r}`),
      ...structural.rows.filter(r => !r.full).map(r => `/country/${r.iso2.toLowerCase()}`)];
    for (const path of paths) out.push({ url: `${BASE}${path}`, changeFrequency: 'monthly', priority: 0.6 });
  }

  // ── Indicator detail pages ──
  const indicators = (indicatorsRes.data ?? []) as Array<{ id: string }>;
  for (const i of indicators) {
    out.push({
      url: `${BASE}/indicator/${i.id}`,
      lastModified: today,
      changeFrequency: 'daily',
      priority: 0.85,
    });
  }

  // ── Top-10 ranking pages (catalog-driven, static slugs) ──
  // Imported lazily to avoid widening the bundle from a sitemap edge call.
  const { TOP_10_CATALOG } = await import('@/lib/ui/top10-catalog');
  for (const t of TOP_10_CATALOG) {
    out.push({
      url: `${BASE}/top-10/${t.slug}`,
      lastModified: today,
      changeFrequency: 'daily',
      priority: 0.85,
    });
  }

  // ── Country groups (static catalog) ──
  const { COUNTRY_GROUPS } = await import('@/lib/groups/catalog');
  for (const g of COUNTRY_GROUPS) {
    out.push({ url: `${BASE}/groups/${g.slug}`, lastModified: today, changeFrequency: 'weekly', priority: 0.75 });
  }

  // ── Topic hub pages ──
  const { TOPIC_CATALOG } = await import('@/lib/ui/topic-catalog');
  for (const t of TOPIC_CATALOG) {
    out.push({
      url: `${BASE}/topics/${t.slug}`,
      lastModified: today,
      changeFrequency: 'daily',
      priority: 0.85,
    });
  }

  // ── Pulse pages: not listed — they are noindex (see pulse/[slug]/layout.tsx). ──
  // ── Glossary entries ──
  // English-only.
  const glossary = (glossaryRes.data ?? []) as MinGlossary[];
  const seenGlossary = new Set<string>();
  for (const g of glossary) {
    if ((g.locale || DEFAULT_LOCALE) !== DEFAULT_LOCALE) continue;
    if (seenGlossary.has(g.slug)) continue;
    seenGlossary.add(g.slug);
    out.push({
      url: `${BASE}/glossary/${g.slug}`,
      lastModified: g.published_at,
      changeFrequency: 'monthly',
      priority: 0.65,
    });
  }

  // ── Research articles ── only pieces that pass the publication gate.
  try {
    const { isPublishable, selectWithStatusFallback } = await import('@/lib/research/publishable');
    const research = await selectWithStatusFallback<{
      slug: string; locale: string; published_at: string; updated_at?: string | null;
      title: string; excerpt: string; related_indicators: string[] | null; status?: string | null;
    }>(
      (columns) =>
        sb
          .from('research_articles')
          .select(columns)
          .eq('locale', DEFAULT_LOCALE)
          .order('published_at', { ascending: false })
          .limit(5000),
      'slug,locale,published_at,title,excerpt,related_indicators',
    );
    const seenResearch = new Set<string>();
    for (const r of research.data) {
      if (!isPublishable(r) || seenResearch.has(r.slug)) continue;
      seenResearch.add(r.slug);
      out.push({
        url: `${BASE}/research/${r.slug}`,
        lastModified: r.updated_at ?? r.published_at,
        changeFrequency: 'monthly',
        priority: 0.7,
      });
    }
  } catch (e) {
    console.warn('[sitemap] research articles skipped:', e);
  }

  return out;
}
