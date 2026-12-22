/**
 * Group averages and rankings. Pure: every figure is computed from the scores
 * the page shows, rounded the same way, so text and tables agree.
 * Averages are unweighted means of the member scores.
 */

import type { RankedCountry } from '../compare/pairs';
import { META_INDEXES, type MetaIndex } from '../ui/tokens';

export type DomainScores = Partial<Record<MetaIndex, number>>;

export interface GroupMember extends RankedCountry {
  /** Position among all tracked countries, 1 = most stressed. */
  rank: number;
  domains: DomainScores;
}

export interface DomainAverage {
  meta: MetaIndex;
  group: number;
  all: number;
  /** group − all, from the rounded averages. */
  gap: number;
}

export interface GroupStats {
  members: GroupMember[]; // most stressed first
  avg: number;
  allAvg: number;
  gap: number;
  total: number; // scored tracked countries
  domains: DomainAverage[];
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** null when fewer than two members have a score: an average would be meaningless. */
export function groupStats(codes: string[], ranked: RankedCountry[], scores: Map<string, DomainScores>): GroupStats | null {
  const wanted = new Set(codes);
  const all: GroupMember[] = ranked.map((r, i) => ({ ...r, rank: i + 1, domains: scores.get(r.code) ?? {} }));
  const members = all.filter(m => wanted.has(m.code));
  if (members.length < 2) return null;
  const avg = round1(mean(members.map(m => m.score)));
  const allAvg = round1(mean(all.map(m => m.score)));
  const values = (rows: GroupMember[], m: MetaIndex) => rows.map(r => r.domains[m]).filter((v): v is number => v !== undefined);
  const domains = META_INDEXES.flatMap(meta => {
    const g = values(members, meta), a = values(all, meta);
    if (g.length === 0) return [];
    const group = round1(mean(g)), overall = round1(mean(a));
    return [{ meta, group, all: overall, gap: round1(group - overall) }];
  });
  return { members, avg, allAvg, gap: round1(avg - allAvg), total: all.length, domains };
}

/** "1.3 points above" / "level with" — reads before "the tracked-country average". */
export function gapPhrase(gap: number): string {
  if (gap === 0) return 'level with';
  return `${Math.abs(gap).toFixed(1)} point${Math.abs(gap) === 1 ? '' : 's'} ${gap > 0 ? 'above' : 'below'}`;
}

export const signedGap = (gap: number) => `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap).toFixed(1)}`;

/** Every pair for small groups; for larger ones the extremes plus neighbours in the group ranking. */
export function groupPairs(members: GroupMember[], maxAll = 21): [GroupMember, GroupMember][] {
  const n = members.length;
  const out: [GroupMember, GroupMember][] = [];
  if ((n * (n - 1)) / 2 <= maxAll) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([members[i], members[j]]);
    return out;
  }
  out.push([members[0], members[n - 1]]);
  for (let i = 0; i < n - 1; i++) out.push([members[i], members[i + 1]]);
  return out;
}

const WITH_ARTICLE = new Set(['AE', 'GB', 'NL', 'US']);

/** Country name inside a sentence: "the United States". */
export const inSentence = (m: { code: string; name: string }) => (WITH_ARTICLE.has(m.code) ? `the ${m.name}` : m.name);
