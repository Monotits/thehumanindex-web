import Link from 'next/link';
import { FULL_INDEX_CODES } from '@/lib/history/universe';

/**
 * The one sentence that keeps the two products apart. Always both numbers,
 * always this order — never "N countries" on its own.
 */
export function coverageText(structuralCount: number): string {
  return `${FULL_INDEX_CODES.size} countries with the full index · ${structuralCount} countries with the structural index`;
}

export function CoverageLine({ count, className }: { count: number; className?: string }) {
  return (
    <p className={className ?? 'text-sm text-foreground-muted'}>
      <strong className="font-medium text-foreground">{coverageText(count)}</strong>{' '}
      (the {FULL_INDEX_CODES.size} included).{' '}
      <Link href="/methodology#structural-coverage" className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">
        What is the difference?
      </Link>
    </p>
  );
}
