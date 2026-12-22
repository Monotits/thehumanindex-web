import { cache } from 'react';
import { loadMetaScores, loadOverview } from '@/lib/compare/load';
import { TRACKED_COUNTRY_CODES } from '@/lib/siteFacts';
import type { RankedCountry } from '@/lib/compare/pairs';
import type { DomainScores } from './derive';

export interface GroupData {
  ranked: RankedCountry[];
  scores: Map<string, DomainScores>;
  asOf: string | null;
}

/**
 * The two queries behind every group page (shared across pages at build time).
 * null without env, or when the database is unreachable during a build; at
 * request time a failed query throws, so ISR keeps the last good page.
 */
export const loadGroupData = cache(async (): Promise<GroupData | null> => {
  try {
    const [overview, metas] = await Promise.all([loadOverview(), loadMetaScores()]);
    if (!overview || !metas) return null;
    const scores = new Map<string, DomainScores>();
    for (const m of metas) {
      if (m.value === null) continue;
      if (!scores.has(m.country_code)) scores.set(m.country_code, {});
      scores.get(m.country_code)![m.meta_index] = Number(m.value);
    }
    const tracked = new Set(TRACKED_COUNTRY_CODES);
    return { ranked: overview.ranked.filter(r => tracked.has(r.code)), scores, asOf: overview.asOf };
  } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return null;
    throw e;
  }
});
