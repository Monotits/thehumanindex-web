import Link from 'next/link';
import { loadStructuralSnapshot } from '@/lib/history/structural';
import { HSI_INPUTS_TOTAL } from '@/lib/history/coverage';
import { flagFor, INCOME_IDS, INCOME_LABELS, REGION_IDS, REGION_LABELS } from '@/lib/history/universe';
import { CoverageLine } from './CoverageLine';
import { StructuralExplorer } from './StructuralExplorer';

/** /countries block for the structural-only countries. Renders nothing until the backfill has run. */
export async function StructuralSection() {
  const snap = await loadStructuralSnapshot();
  if (!snap) return null;
  const rows = snap.rows.filter(r => !r.full);
  return (
    <section id="structural" className="border-t border-border bg-background-alt/30 scroll-mt-24">
      <div className="max-w-screen mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-2xl mb-8">
          <p className="text-xs uppercase tracking-wider text-foreground-muted mb-2 font-medium">Structural index only</p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-3 text-balance">
            {rows.length} more countries, on World Bank data alone
          </h2>
          <p className="text-foreground-muted text-pretty mb-3">
            These countries do not have the full index shown above. Each has a structural index instead: its own time series up to {snap.year},
            built from up to {HSI_INPUTS_TOTAL} World Bank series. It shows change within a country. It does not support comparisons between
            countries, so this list is alphabetical and carries no scores.
          </p>
          <CoverageLine count={snap.count} />
          <p className="mt-2 text-sm">
            <Link href="/countries/structural" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground text-foreground-muted">
              All {snap.count} countries by region →
            </Link>
          </p>
        </div>
        <StructuralExplorer
          rows={rows.map(r => ({ iso2: r.iso2, name: r.name, flag: flagFor(r.iso2), region: r.region, income: r.income }))}
          regions={REGION_IDS.filter(id => rows.some(r => r.region === id)).map(id => ({ id, label: REGION_LABELS[id] }))}
          incomes={INCOME_IDS.filter(id => rows.some(r => r.income === id)).map(id => ({ id, label: INCOME_LABELS[id] }))}
        />
      </div>
    </section>
  );
}
