import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbJsonLd, ItemListJsonLd } from '@/components/JsonLd';
import { longDateUTC } from '@/components/geo/KeyFacts';
import { COUNTRY_GROUPS, groupHeading, MEMBERSHIP_AS_OF, trackedMembers } from '@/lib/groups/catalog';
import { groupStats, signedGap } from '@/lib/groups/derive';
import { loadGroupData } from '@/lib/groups/load';
import { COUNTRY_COUNT } from '@/lib/siteFacts';
import { bandFor } from '@/lib/ui/tokens';

export const revalidate = 86400;

const URL = 'https://thehumanindex.org/groups';
const title = 'Country groups: G7, G20, EU, OECD and BRICS stress averages';
const description =
  `Average stress score of ${COUNTRY_GROUPS.length} country groups, from the G7 to the Commonwealth, based on the ${COUNTRY_COUNT} countries The Human Index tracks. Shows how many members each average covers.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: URL },
  openGraph: { title: 'Country groups — The Human Index', description, url: URL, type: 'website', siteName: 'The Human Index', images: ['/og-image.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og-image.png'] },
};

export default async function GroupsIndexPage() {
  const data = await loadGroupData();
  const rows = COUNTRY_GROUPS
    .map(g => ({ g, tracked: trackedMembers(g).length, stats: data && groupStats(g.members, data.ranked, data.scores) }))
    .sort((a, b) => (b.stats?.avg ?? -1) - (a.stats?.avg ?? -1));
  const scored = rows.filter(r => r.stats);
  const top = scored[0], bottom = scored[scored.length - 1];
  const th = 'py-3 pr-4 font-medium whitespace-nowrap';

  return (
    <div className="min-h-screen">
      <BreadcrumbJsonLd items={[{ name: 'Home', url: 'https://thehumanindex.org' }, { name: 'Country groups', url: URL }]} />
      <ItemListJsonLd name="Country groups by average stress score" url={URL} items={rows.map(({ g }) => ({ name: groupHeading(g), url: `${URL}/${g.slug}` }))} />
      <header className="border-b border-border bg-background-alt/40">
        <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs uppercase tracking-wider text-foreground-muted mb-3 font-medium">Country groups · {COUNTRY_GROUPS.length}</p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight text-balance">
            Stress by country group
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground-muted text-pretty max-w-2xl leading-relaxed">
            {top?.stats && bottom?.stats && top !== bottom && (
              <>As of {longDateUTC(data!.asOf)}, the highest average composite of these groups is that of {top.g.definite} ({top.stats.avg.toFixed(1)})
                and the lowest that of {bottom.g.definite} ({bottom.stats.avg.toFixed(1)}); all {top.stats.total} tracked countries average {top.stats.allAvg.toFixed(1)}. </>
            )}
            Each average is the unweighted mean of the members The Human Index tracks, which for most groups is only part of the membership.
          </p>
        </div>
      </header>

      <section className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">Country groups by average composite stress score, highest first</caption>
            <thead>
              <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
                <th scope="col" className={`${th} text-left`}>Group</th>
                <th scope="col" className={th}>Members tracked</th>
                <th scope="col" className={th}>Average score</th>
                <th scope="col" className={th}>vs all tracked</th>
                <th scope="col" className={`${th} text-left`}>Most stressed</th>
                <th scope="col" className={`${th} text-left`}>Least stressed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ g, tracked, stats }) => {
                const band = bandFor(stats?.avg);
                const hi = stats?.members[0], lo = stats?.members[stats.members.length - 1];
                return (
                  <tr key={g.slug} className="border-b border-border text-right">
                    <th scope="row" className="py-3 pr-4 text-left font-medium whitespace-nowrap">
                      <Link href={`/groups/${g.slug}`} className="hover:underline underline-offset-2">{g.name}</Link>
                    </th>
                    <td className="py-3 pr-4 tabular-nums text-foreground-muted whitespace-nowrap">{tracked} of {g.members.length}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums font-semibold" style={{ color: band ? `var(--band-${band})` : undefined }}>{stats?.avg.toFixed(1) ?? '—'}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-foreground-muted">{stats ? signedGap(stats.gap) : '—'}</td>
                    <td className="py-3 pr-4 text-left whitespace-nowrap">{hi ? <>{hi.name} <span className="font-mono text-xs text-foreground-muted">{hi.score.toFixed(1)}</span></> : '—'}</td>
                    <td className="py-3 pr-4 text-left whitespace-nowrap">{lo ? <>{lo.name} <span className="font-mono text-xs text-foreground-muted">{lo.score.toFixed(1)}</span></> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-xs text-foreground-subtle max-w-2xl">
          Scores run from 0 to 100; higher means more stress. Groups overlap, so one country can count in several averages. Membership checked {longDateUTC(MEMBERSHIP_AS_OF)}.
        </p>
      </section>
    </div>
  );
}
