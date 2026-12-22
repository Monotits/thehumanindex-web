import Link from 'next/link';
import { ordinal } from '@/components/geo/KeyFacts';
import { loadStructuralSnapshot } from '@/lib/history/structural';
import { FULL_INDEX_CODES } from '@/lib/history/universe';

/** Full-index country pages: where the country stands on the structural index among ALL scored countries. */
export async function StructuralRankNote({ code, name }: { code: string; name: string }) {
  // Secondary line on a page that has its own data: never let it break the page.
  const snap = await loadStructuralSnapshot().catch(() => null);
  const row = snap?.rows.find(r => r.iso2 === code.toUpperCase());
  if (!snap || !row) return null;
  return (
    <p className="mt-4 text-sm text-foreground-muted max-w-2xl text-pretty">
      On this structural index, {name} ranks {ordinal(row.rank)} of the {snap.count} countries that have it (1st = most stressed),
      at {row.score.toFixed(1)} in {snap.year}. That is a different ranking from the full index, which covers {FULL_INDEX_CODES.size} countries.{' '}
      <Link href="/countries/structural" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">Structural ranking</Link>
    </p>
  );
}
