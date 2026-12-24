/**
 * Layoff feed arithmetic, shared by the homepage block and /layoffs. Pure.
 *
 * Only the structured `people_affected` column is used. Null (or 0) means the
 * feed holds no figure, NOT that the company disclosed none: SEC rows arrive
 * without a headcount even when the filing states one. Copy must say
 * "no headcount figure", never "not disclosed".
 */

import { displayCompany } from './ui/company';

export const LAYOFF_WINDOW_DAYS = 30;
const DAY = 86_400_000;

export interface LayoffEvent {
  company: string;
  people_affected: number | null;
  announcement_date: string; // YYYY-MM-DD
  id?: string;
  source_name?: string;
  source_url?: string;
  industry?: string | null;
  workforce_percent?: number | null;
  is_ai_driven?: boolean;
}

export interface SourceLink {
  label: string;
  url: string;
}

export const hasSize = (l: { people_affected: number | null }): boolean => (l.people_affected ?? 0) > 0;

/** First announcement date inside the window. */
export function windowStart(now: number = Date.now()): string {
  return new Date(now - LAYOFF_WINDOW_DAYS * DAY).toISOString().slice(0, 10);
}

/** Largest known size first, then rows without a figure; newest first within each. */
export function bySizeThenDate(a: LayoffEvent, b: LayoffEvent): number {
  return (b.people_affected ?? 0) - (a.people_affected ?? 0) || b.announcement_date.localeCompare(a.announcement_date);
}

// ── Company identity ───────────────────────────────────────────────

const LEGAL_SUFFIX = /\s(?:inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc|lp|llp|holdings?|and)$/;

/**
 * Names that no spelling rule can connect. Checked by hand; keys are plainName()
 * output. Only add a pair when a filing or report confirms the relationship:
 * "Vertex, Inc." (tax software) and "Vertex Pharmaceuticals" look just like the
 * Capricor pair and are unrelated.
 */
const SAME_COMPANY: Record<string, string> = {
  'capricor': 'capricor therapeutics', // Capricor, Inc.: wholly owned subsidiary (10-K FY2025)
  'wisk aero': 'archer aviation',      // bought from Boeing; one cut across both, staff told 3 Dec 2026
  'federal express': 'fedex',
  'united parcel service': 'ups',
};

/** Lower case, no accents, punctuation, bracketed notes, leading "the" or legal suffixes. */
function plainName(raw: string): string {
  let s = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\([^)]*\)/g, ' ')          // tickers, street addresses, side names
    .replace(/\s*\/[a-z]{2,3}\/\s*$/, '') // EDGAR state tag: "Goodyear ... /oh/"
    .replace(/[.'’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/^the (?=.)/, '');
  for (let prev = ''; prev !== s;) {
    prev = s;
    s = s.replace(LEGAL_SUFFIX, '');
  }
  return s;
}

export interface CompanyIdentity {
  /** Legal name, after SAME_COMPANY. */
  key: string;
  /** Trade name from "X dba Y", if any. */
  trade: string | null;
  /** Which WARN site: the name before SAME_COMPANY plus the " - Site" or "(street address)" part. */
  site: string;
}

export function companyIdentity(name: string): CompanyIdentity {
  const canonical = (n: string) => (Object.hasOwn(SAME_COMPANY, n) ? SAME_COMPANY[n] : n);
  const [legalPart, tradePart] = displayCompany(name).split(/[\s,(]+d\/?b\/?a\.?\s+/i);
  // "Capricor, Inc. - SD1": what follows a spaced dash is a site, not the company.
  const [head, ...rest] = legalPart.split(/\s+[-–—]\s+/);
  const plain = plainName(head) || plainName(legalPart) || legalPart.trim().toLowerCase();
  const address = /\((\d[^)]*)\)/.exec(legalPart)?.[1] ?? '';
  const trade = tradePart ? plainName(tradePart.split(/\s+[-–—]\s+/)[0]) : '';
  return {
    key: canonical(plain),
    trade: trade ? canonical(trade) : null,
    site: `${plain}|${`${rest.join(' ')} ${address}`.toLowerCase().trim()}`,
  };
}

/** Two different companies that only share a trade name (franchisees) do not match. */
function sameCompany(a: CompanyIdentity, b: CompanyIdentity): boolean {
  return a.key === b.key || a.trade === b.key || b.trade === a.key;
}

// ── Merging ────────────────────────────────────────────────────────

const isSec = (l: LayoffEvent) => /\bSEC\b|EDGAR/i.test(l.source_name ?? '');
const isWarn = (l: LayoffEvent) => /\bWARN\b/i.test(l.source_name ?? '');

type Member<T> = { row: T; who: CompanyIdentity };

/**
 * WARN rows whose headcounts add up to one announcement. Each site counts once:
 * a second notice for the same site on another date is an amendment, so only the
 * newest date counts; the same number twice for one site and date is a repeat.
 */
function warnRowsToSum<T extends LayoffEvent>(newestFirst: Member<T>[]): T[] {
  const taken = new Map<string, T[]>();
  for (const { row, who } of newestFirst) {
    if (!isWarn(row) || !hasSize(row)) continue;
    const site = taken.get(who.site);
    if (!site) taken.set(who.site, [row]);
    else if (site[0].announcement_date === row.announcement_date && site.every(r => r.people_affected !== row.people_affected)) site.push(row);
  }
  return [...taken.values()].flat();
}

function combine<T extends LayoffEvent>(members: Member<T>[]): T & { sources: SourceLink[] } {
  const rows = members.map(m => m.row);
  const warn = warnRowsToSum(members).sort((a, b) => b.people_affected! - a.people_affected!);
  const warnSum = warn.reduce((s, r) => s + r.people_affected!, 0);
  const sec = rows.find(r => isSec(r) && hasSize(r));
  const news = rows.find(r => !isSec(r) && !isWarn(r) && hasSize(r));

  let base = rows[0], figure = base.people_affected;
  if (sec) [base, figure] = [sec, sec.people_affected];
  else if (news && news.people_affected! >= warnSum) [base, figure] = [news, news.people_affected];
  else if (warnSum > 0) [base, figure] = [warn[0], warnSum];

  // Name: the SEC registrant, else the shortest spelling of the parent's own name.
  let company = base.company;
  if (rows.length > 1) {
    const own = members.filter(m => m.who.site.startsWith(`${m.who.key}|`)).map(m => m.row.company);
    company = rows.find(isSec)?.company
      ?? (own.length ? own : rows.map(r => r.company)).reduce((a, b) => (b.length < a.length ? b : a));
  }

  const sources: SourceLink[] = [];
  for (const r of [base, ...rows]) {
    if (r.source_url && !sources.some(s => s.url === r.source_url)) sources.push({ label: sourceLabel(r), url: r.source_url });
  }
  return {
    ...base,
    company,
    people_affected: figure,
    industry: base.industry ?? rows.find(r => r.industry)?.industry ?? null,
    workforce_percent: base.workforce_percent ?? rows.find(r => r.workforce_percent)?.workforce_percent ?? null,
    is_ai_driven: rows.some(r => r.is_ai_driven),
    sources,
  };
}

/**
 * One row per announcement: reports about the same company at most 7 days apart
 * are one event. Its headcount comes from one kind of source, never a mix:
 *   1. the newest SEC filing with a figure (company-wide);
 *   2. otherwise the sum of the WARN sites, which are parts of one cut;
 *      a news figure replaces it only when at least as large, because WARN
 *      covers a single state and so is a floor for the company-wide number;
 *   3. otherwise the newest news report with a figure.
 * SEC and WARN figures overlap, so they are never added. All links are kept.
 */
export function mergeReports<T extends LayoffEvent>(rows: T[]): (T & { sources: SourceLink[] })[] {
  // Fixed order, so the result does not depend on how the database returned ties.
  const sorted = [...rows].sort((a, b) =>
    b.announcement_date.localeCompare(a.announcement_date) || a.company.localeCompare(b.company) || (a.id ?? '').localeCompare(b.id ?? ''));
  let groups: Member<T>[][] = [];
  for (const row of sorted) {
    const member = { row, who: companyIdentity(row.company) };
    const at = Date.parse(row.announcement_date);
    // Each group starts with its newest report. "A dba B" can join a group for A and one for B.
    const hits = groups.filter(g => Date.parse(g[0].row.announcement_date) - at <= 7 * DAY && g.some(m => sameCompany(m.who, member.who)));
    if (hits.length === 0) { groups.push([member]); continue; }
    if (hits.length > 1) {
      groups = groups.filter(g => g === hits[0] || !hits.includes(g));
      hits[0].push(...hits.slice(1).flat());
      hits[0].sort((a, b) => b.row.announcement_date.localeCompare(a.row.announcement_date));
    }
    hits[0].push(member);
  }
  return groups.map(combine);
}

// ── Labels ─────────────────────────────────────────────────────────

/** The Hacker News feed links to other sites: name the site, not the feed. */
export function sourceLabel(l: { source_name?: string; source_url?: string }): string {
  const name = l.source_name ?? '';
  if (!/^(?:HN\b|Hacker News)/i.test(name)) return name;
  let host = '';
  try { host = new URL(l.source_url ?? '').hostname.replace(/^www\./, ''); } catch { /* no usable link */ }
  return host && host !== 'news.ycombinator.com' ? `${host}, via Hacker News` : 'Hacker News';
}

/** 7 → "7%", 7.5 → "7.5%" */
export const formatPercent = (n: number): string => `${Number(Number(n).toFixed(1))}%`;

// ── Totals ─────────────────────────────────────────────────────────

export interface LayoffTotals {
  jobs: number;
  withSize: number;
  withoutSize: number;
  total: number;
}

export function layoffTotals(events: LayoffEvent[]): LayoffTotals {
  const sized = events.filter(hasSize);
  return {
    jobs: sized.reduce((s, l) => s + (l.people_affected ?? 0), 0),
    withSize: sized.length,
    withoutSize: events.length - sized.length,
    total: events.length,
  };
}

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** "1,300 job cuts across 2 announcements; 25 more without a headcount figure" */
export function totalsSentence(t: LayoffTotals): string {
  const period = `in the last ${LAYOFF_WINDOW_DAYS} days`;
  if (t.total === 0) return `No layoff announcements ${period}.`;
  if (t.withSize === 0) {
    return t.total === 1
      ? `1 layoff announcement ${period}, without a headcount figure in our feed.`
      : `${plural(t.total, 'layoff announcement')} ${period}, none with a headcount figure in our feed.`;
  }
  const rest = t.withoutSize > 0 ? `; ${t.withoutSize.toLocaleString('en-US')} more without a headcount figure in our feed` : '';
  return `${plural(t.jobs, 'job cut')} across ${plural(t.withSize, 'announcement')} ${period}${rest}.`;
}
