/**
 * Country-pair slugs for /compare/[pair]. Pure and import-free: used by the
 * page, the sitemap, the client-side picker and the OG image.
 *
 * Canonical slug = lowercase ISO2 codes in alphabetical order: "de-vs-us".
 */

export interface ParsedPair {
  a: string; // uppercase ISO2, alphabetically first
  b: string;
  slug: string; // canonical slug
  canonical: boolean; // the parsed string already was the canonical slug
}

export function pairSlug(x: string, y: string): string {
  const [a, b] = [x.toLowerCase(), y.toLowerCase()].sort();
  return `${a}-vs-${b}`;
}

/** null when the string is not a pair of two different two-letter codes. */
export function parsePair(raw: string): ParsedPair | null {
  const m = /^([a-z]{2})-vs-([a-z]{2})$/i.exec(raw);
  if (!m) return null;
  const [a, b] = [m[1].toUpperCase(), m[2].toUpperCase()].sort();
  if (a === b) return null;
  const slug = pairSlug(a, b);
  return { a, b, slug, canonical: raw === slug };
}

/** Every unordered pair of the given codes, as canonical slugs. */
export function allPairSlugs(codes: string[]): string[] {
  const sorted = [...new Set(codes.map(c => c.toLowerCase()))].sort();
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) out.push(pairSlug(sorted[i], sorted[j]));
  }
  return out;
}

/** Hand-picked entry points (neighbours and frequent economic comparisons). */
export const FEATURED_PAIRS: [string, string][] = [
  ['GB', 'US'], ['CA', 'US'], ['DE', 'FR'], ['DE', 'US'], ['JP', 'KR'], ['AU', 'NZ'],
  ['ES', 'IT'], ['NO', 'SE'], ['AR', 'BR'], ['FR', 'GB'], ['MX', 'US'], ['CH', 'DE'],
];

/** English country name for an ISO2 code when the database is not reachable. */
export function fallbackName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export interface RankedCountry {
  code: string;
  name: string;
  flag: string;
  region: string | null;
  score: number;
}

/** The n countries whose composite is closest to `code`, excluding `skip`. */
export function nearestRanked(ranked: RankedCountry[], code: string, n: number, skip: string[] = []): RankedCountry[] {
  const me = ranked.find(r => r.code === code);
  if (!me) return [];
  return ranked
    .filter(r => r.code !== code && !skip.includes(r.code))
    .sort((x, y) => Math.abs(x.score - me.score) - Math.abs(y.score - me.score) || x.code.localeCompare(y.code))
    .slice(0, n);
}
