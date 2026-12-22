'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { trackEvent } from '@/lib/analytics';
import { pairSlug } from '@/lib/compare/pairs';

interface Option { code: string; name: string }

/** Two selects → /compare/{pair}. Links below the picker cover the no-JS case. */
export function ComparePicker({ countries, initial }: { countries: Option[]; initial: [string, string] }) {
  const router = useRouter();
  const [a, setA] = useState(initial[0]);
  const [b, setB] = useState(initial[1]);
  const same = a === b;

  const select = (label: string, id: string, value: string, set: (v: string) => void) => (
    <label htmlFor={id} className="flex flex-col gap-1 text-xs uppercase tracking-wider text-foreground-muted font-medium">
      {label}
      <select
        id={id}
        value={value}
        onChange={e => set(e.target.value)}
        className="min-w-[12rem] rounded-md border border-border-strong bg-background px-3 py-2.5 text-base normal-case tracking-normal font-normal text-foreground"
      >
        {countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </label>
  );

  return (
    <form
      className="flex flex-wrap items-end gap-4"
      onSubmit={e => {
        e.preventDefault();
        if (same) return;
        const slug = pairSlug(a, b);
        trackEvent('compare_picked', { pair: slug });
        router.push(`/compare/${slug}`);
      }}
    >
      {select('First country', 'compare-a', a, setA)}
      {select('Second country', 'compare-b', b, setB)}
      <button
        type="submit"
        disabled={same}
        className="rounded-md bg-accent text-accent-fg px-5 py-2.5 text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50"
      >
        Compare →
      </button>
      {same && <p role="status" className="basis-full text-sm text-foreground-muted">Pick two different countries.</p>}
    </form>
  );
}
