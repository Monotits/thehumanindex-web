import Link from 'next/link';
import { CURRENT_METHOD_VERSION, latestMethodologyChange } from '@/lib/changelog/entries';

/**
 * Shown on Research articles published on or before the
 * newest methodology change: the indicators, sources and figures they quote
 * may since have been revised or retired. Same-day articles count as "before"
 * because the changelog is dated by day. Pulse uses lib/pulse/scoreNote.
 */
export function MethodologyDriftNote({ publishedAt }: { publishedAt: string | null | undefined }) {
  const changed = latestMethodologyChange();
  if (!changed || !publishedAt || publishedAt.slice(0, 10) > changed) return null;
  const when = new Date(`${changed}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return (
    <aside className="mb-8 rounded-lg border border-border bg-background-alt/40 px-4 py-3 text-sm text-foreground-muted" aria-label="Methodology changed since publication">
      <strong className="text-foreground font-medium">Written before the methodology update of {when}.</strong>{' '}
      Some indicators, sources or figures quoted here have since been revised or retired (current version v{CURRENT_METHOD_VERSION}).{' '}
      <Link href="/changelog" className="underline underline-offset-2">See what changed</Link>.
    </aside>
  );
}
