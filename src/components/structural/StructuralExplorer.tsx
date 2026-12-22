'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { StressBand } from '@/components/ui/StressBand';
import type { StressBand as Band } from '@/lib/ui/tokens';

export interface StructuralExplorerRow {
  iso2: string; name: string; flag: string; region: string; income: string; score: number; band: Band; rank: number;
}
interface Option { id: string; label: string }

/** Structural-only countries with region / income filters. Server-rendered unfiltered, so every link is in the HTML. */
export function StructuralExplorer({ rows, regions, incomes, total }: {
  rows: StructuralExplorerRow[]; regions: Option[]; incomes: Option[]; total: number;
}) {
  const [region, setRegion] = useState('');
  const [income, setIncome] = useState('');
  const shown = useMemo(
    () => rows.filter(r => (!region || r.region === region) && (!income || r.income === income)),
    [rows, region, income],
  );
  const select = 'rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground max-w-full';
  return (
    <div>
      <div className="flex flex-wrap items-end gap-4 mb-5">
        <label className="flex flex-col gap-1 text-xs text-foreground-muted max-w-full">
          Region
          <select className={select} value={region} onChange={e => setRegion(e.target.value)}>
            <option value="">All regions</option>
            {regions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-foreground-muted max-w-full">
          Income group
          <select className={select} value={income} onChange={e => setIncome(e.target.value)}>
            <option value="">All income groups</option>
            {incomes.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <p className="text-xs text-foreground-subtle py-2" aria-live="polite">
          {shown.length} structural-only {shown.length === 1 ? 'country' : 'countries'} shown
        </p>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-foreground-muted">No structural-only country matches both filters.</p>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 border-t border-border">
          {shown.map(r => (
            <li key={r.iso2} className="border-b border-border">
              <Link href={`/country/${r.iso2.toLowerCase()}`} prefetch={false} className="group flex items-center gap-3 py-2.5">
                <span aria-hidden="true">{r.flag}</span>
                <span className="flex-1 min-w-0 truncate text-sm font-medium group-hover:underline underline-offset-2 decoration-foreground-subtle/40">{r.name}</span>
                <span className="text-xs text-foreground-subtle tabular-nums" title={`Rank among ${total} countries with the structural index`}>#{r.rank}</span>
                <span className="font-mono tabular-nums text-sm font-semibold">{r.score.toFixed(1)}</span>
                <StressBand band={r.band} score={null} showScore={false} variant="pill" size="sm" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
