import Link from 'next/link';
import { groupsFor } from '@/lib/groups/catalog';

/** Country page: "Member of: G7 · OECD …" (static membership list, no query). */
export function GroupLinks({ code }: { code: string }) {
  const groups = groupsFor(code);
  if (groups.length === 0) return null;
  return (
    <p className="mt-4 text-sm text-foreground-muted">
      Member of:{' '}
      {groups.map((g, i) => (
        <span key={g.slug}>
          {i > 0 && <span aria-hidden="true"> · </span>}
          <Link href={`/groups/${g.slug}`} prefetch={false} className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">
            {g.name}
          </Link>
        </span>
      ))}
    </p>
  );
}
