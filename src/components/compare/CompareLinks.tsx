import Link from 'next/link';
import { loadOverview } from '@/lib/compare/load';
import { nearestRanked, pairSlug, type RankedCountry } from '@/lib/compare/pairs';

/** Country page: "Compare {country} with…" — nearest in the ranking, then same-region peers. */
export async function CompareLinks({ code, name }: { code: string; name: string }) {
  // Navigation only: never let it take the country page down.
  const overview = await loadOverview().catch(() => null);
  if (!overview) return null;
  const near = nearestRanked(overview.ranked, code, 4);
  const region = overview.countries.find(c => c.code === code)?.region;
  const peers = region
    ? nearestRanked(overview.ranked.filter(r => r.region === region), code, 4, near.map(n => n.code))
    : [];
  if (near.length === 0) return null;

  const group = (title: string, list: RankedCountry[]) => list.length > 0 && (
    <div>
      <h3 className="text-sm font-medium uppercase tracking-wider text-foreground-muted mb-3">{title}</h3>
      <ul className="flex flex-wrap gap-2 text-sm">
        {list.map(c => (
          <li key={c.code}>
            <Link
              href={`/compare/${pairSlug(code, c.code)}`}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 hover:bg-background-alt transition-colors"
            >
              <span aria-hidden="true">{c.flag}</span>
              <span className="sr-only">{name} vs </span>{c.name}
              <span className="font-mono tabular-nums text-xs text-foreground-muted">{c.score.toFixed(1)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section id="compare" className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-border scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Compare {name} with…</h2>
        <Link href="/compare" className="text-sm text-foreground-muted hover:text-foreground">Any other country →</Link>
      </div>
      <div className="grid md:grid-cols-2 gap-8">
        {group('Closest scores', near)}
        {group(`Also in ${region}`, peers)}
      </div>
    </section>
  );
}
