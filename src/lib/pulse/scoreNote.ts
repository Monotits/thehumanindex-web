/**
 * One-line notes that date the scores a Pulse quotes.
 *
 * A Pulse is a dated text and is never rewritten, so after a methodology
 * change it quotes composites that no longer match the page around it. The
 * row does not store the score it was written with; the publication day and
 * the changelog tell which methodology version it used.
 *
 * Relative imports only, so scripts/regression-check.cjs can run it.
 */
import { CHANGELOG, CURRENT_METHOD_VERSION, latestMethodologyChange } from '../changelog/entries';

const day = (iso: string) => iso.slice(0, 10);

export function shortDateUTC(iso: string): string {
  return new Date(`${day(iso)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

/**
 * Methodology version in force on a day, or null when it changed that day
 * (the changelog has no time of day) or the day is older than the changelog.
 */
export function methodVersionOn(iso: string): string | null {
  const before = CHANGELOG.find(e => e.date < day(iso))?.version ?? null;
  const upTo = CHANGELOG.find(e => e.date <= day(iso))?.version ?? null;
  return before === upTo ? before : null;
}

/** Published on or before the day of the newest methodology change. */
export function predatesMethodology(publishedAt: string): boolean {
  const changed = latestMethodologyChange();
  return changed !== null && day(publishedAt) <= changed;
}

/** Note for one Pulse, or null when it was written under the current methodology. */
export function pulseScoreNote(
  publishedAt: string,
  current?: { score: number | null; computedAt: string | null } | null,
): string | null {
  if (!predatesMethodology(publishedAt)) return null;
  const changed = latestMethodologyChange()!;
  const version = methodVersionOn(publishedAt);
  const published = `Published ${shortDateUTC(publishedAt)}`;
  const text = version
    ? `${published} under methodology v${version} (now v${CURRENT_METHOD_VERSION}); scores have since been recalculated.`
    : day(publishedAt) === changed
      ? `${published}, the day methodology v${CURRENT_METHOD_VERSION} took effect; scores may have been recalculated since.`
      : `${published} under an earlier methodology (now v${CURRENT_METHOD_VERSION}); scores have since been recalculated.`;
  // A composite computed before the change is not the recalculated one.
  if (current?.score == null || !current.computedAt || day(current.computedAt) < changed) return text;
  return `${text} Composite as of ${shortDateUTC(current.computedAt)}: ${Number(current.score).toFixed(1)}.`;
}

/** Note for a list of Pulse titles, or null when none predates the current methodology. */
export function pulseListNote(rows: { published_at: string }[]): string | null {
  if (!rows.some(r => predatesMethodology(r.published_at))) return null;
  return `Articles published up to ${shortDateUTC(latestMethodologyChange()!)} quote scores from before methodology v${CURRENT_METHOD_VERSION}; those scores have since been recalculated.`;
}
