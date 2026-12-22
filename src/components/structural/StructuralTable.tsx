import Link from 'next/link';
import { StressBand } from '@/components/ui/StressBand';
import { META_LABELS } from '@/lib/ui/tokens';
import { HSI_DOMAINS, HSI_INPUTS_TOTAL } from '@/lib/history/coverage';
import type { StructuralRow } from '@/lib/history/structural';
import { flagFor } from '@/lib/history/universe';

/** Ranking table (plain HTML). `position` = rank inside the shown list; `rank` = among all scored countries. */
export function StructuralTable({ rows, caption, regional = false }: { rows: StructuralRow[]; caption: string; regional?: boolean }) {
  const th = 'py-3 pr-4 font-medium whitespace-nowrap';
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted text-right">
            <th scope="col" className={`${th} text-left`}>#</th>
            {regional && <th scope="col" className={th}>Overall</th>}
            <th scope="col" className={`${th} text-left`}>Country</th>
            <th scope="col" className={`${th} text-left`}>Index available</th>
            <th scope="col" className={th}>Structural score</th>
            <th scope="col" className={`${th} text-left`}>Band</th>
            {HSI_DOMAINS.map(d => <th key={d} scope="col" className={th}>{META_LABELS[d]}</th>)}
            <th scope="col" className={th}>Inputs</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.iso2} className="border-b border-border hover:bg-background-alt/50 text-right">
              <td className="py-2.5 pr-4 text-left text-xs text-foreground-subtle tabular-nums">
                {regional ? (i > 0 && rows[i - 1].score === r.score ? rows.findIndex(x => x.score === r.score) + 1 : i + 1) : r.rank}
              </td>
              {regional && <td className="py-2.5 pr-4 text-xs text-foreground-subtle tabular-nums">{r.rank}</td>}
              <th scope="row" className="py-2.5 pr-4 text-left font-medium whitespace-nowrap">
                <Link href={`/country/${r.iso2.toLowerCase()}`} prefetch={false} className="inline-flex items-center gap-2 hover:underline underline-offset-2 decoration-foreground-subtle/40">
                  <span aria-hidden="true">{flagFor(r.iso2)}</span>{r.name}
                </Link>
              </th>
              <td className="py-2.5 pr-4 text-left text-xs text-foreground-muted whitespace-nowrap">{r.full ? 'Full + structural' : 'Structural only'}</td>
              <td className="py-2.5 pr-4 font-mono tabular-nums font-semibold">{r.score.toFixed(1)}</td>
              <td className="py-2.5 pr-4 text-left"><StressBand band={r.band} score={null} showScore={false} variant="pill" size="sm" /></td>
              {HSI_DOMAINS.map(d => (
                <td key={d} className="py-2.5 pr-4 font-mono tabular-nums text-foreground-muted">{r.domains[d]?.toFixed(1) ?? '—'}</td>
              ))}
              <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-foreground-subtle">{r.inputs}/{HSI_INPUTS_TOTAL}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
