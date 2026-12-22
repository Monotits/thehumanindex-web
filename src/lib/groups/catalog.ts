/**
 * Country groups for /groups. Pure and free of path aliases (the regression
 * check compiles it on its own).
 *
 * `members` is the FULL official list, tracked or not, so every page can say
 * "N of M members tracked" and name what is missing. Which members count in
 * the averages is derived from the full-index list, never typed here.
 */

import { TRACKED_COUNTRY_CODES } from '../siteFacts';

/** Date the lists below were last checked against their sources. */
export const MEMBERSHIP_AS_OF = '2026-12-22';

export interface CountryGroup {
  slug: string;
  /** Short name: "G7". */
  name: string;
  /** Used before a noun, mid-sentence: "euro area" → "euro area countries". */
  adjective: string;
  /** With its article: "the G7". */
  definite: string;
  /** ISO2 codes of every member country. */
  members: string[];
  source: { label: string; url: string };
  /** Membership facts a reader needs to interpret the list. */
  note?: string;
}

const codes = (s: string) => s.trim().split(/\s+/);

export const COUNTRY_GROUPS: CountryGroup[] = [
  {
    slug: 'g7', name: 'G7', adjective: 'G7', definite: 'the G7',
    members: codes('CA FR DE IT JP GB US'),
    source: { label: 'French G7 presidency 2026', url: 'https://www.elysee.fr/en/G7evian/2026/03/11/what-is-the-g7-1' },
    note: 'The European Union also takes part in the G7 but is not a country and has no score.',
  },
  {
    slug: 'g20', name: 'G20', adjective: 'G20', definite: 'the G20',
    members: codes('AR AU BR CA CN FR DE IN ID IT JP KR MX RU SA ZA TR GB US'),
    source: { label: 'SAIIA G20 Resource Centre', url: 'https://saiia.org.za/g20-resource-centre/the-g20/' },
    note: 'The list has the 19 member countries. The European Union and the African Union are members too, but have no score. South Africa was not invited to the December 2026 summit; it maintains that it remains a member and is counted here.',
  },
  {
    slug: 'eu', name: 'EU', adjective: 'EU', definite: 'the EU',
    members: codes('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'),
    source: { label: 'European Union', url: 'https://european-union.europa.eu/principles-countries-history/eu-countries_en' },
  },
  {
    slug: 'euro-area', name: 'Euro area', adjective: 'euro area', definite: 'the euro area',
    members: codes('AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'),
    source: { label: 'European Commission', url: 'https://economy-finance.ec.europa.eu/euro/eu-countries-and-euro_en' },
  },
  {
    slug: 'oecd', name: 'OECD', adjective: 'OECD', definite: 'the OECD',
    members: codes(`AU AT BE CA CL CO CR CZ DK EE FI FR DE GR HU IS IE IL IT JP KR LV LT LU MX NL NZ NO PL PT SK SI
      ES SE CH TR GB US`),
    source: { label: 'OECD', url: 'https://www.oecd.org/en/about/members-partners.html' },
  },
  {
    slug: 'brics', name: 'BRICS', adjective: 'BRICS', definite: 'BRICS',
    members: codes('BR RU IN CN ZA EG ET IR AE ID SA'),
    source: {
      label: 'Business Today, September 2026',
      url: 'https://www.businesstoday.in/latest/trends/photo/brics-quietly-grew-from-5-countries-to-11-heres-exactly-who-joined-when-and-the-one-holdout-554989-2026-09-11',
    },
    note: 'The count of 11 follows the 2025 and 2026 presidencies and includes Saudi Arabia, whose officials have said it has not formally accepted membership.',
  },
  {
    slug: 'nordics', name: 'Nordic countries', adjective: 'Nordic', definite: 'the Nordic countries',
    members: codes('DK FI IS NO SE'),
    source: { label: 'Nordic Co-operation', url: 'https://www.norden.org/en/information/facts-about-nordic-countries' },
    note: 'The five sovereign states. The Faroe Islands, Greenland and Åland are also part of the Nordic Region.',
  },
  {
    slug: 'nato', name: 'NATO', adjective: 'NATO', definite: 'NATO',
    members: codes(`AL BE BG CA HR CZ DK EE FI FR DE GR HU IS IT LV LT LU ME MK NO PL PT RO SK SI ES SE NL TR GB US`),
    source: { label: 'NATO', url: 'https://www.nato.int/cps/en/natohq/topics_52044.htm' },
  },
  {
    slug: 'commonwealth', name: 'Commonwealth', adjective: 'Commonwealth', definite: 'the Commonwealth',
    members: codes(`AG AU BS BD BB BZ BW BN CM CA CY DM SZ FJ GA GM GH GD GY IN JM KE KI LS MW MY MV MT MU MZ NA NR NZ
      NG PK PG RW KN LC VC WS SC SL SG SB ZA LK TZ TG TO TT TV UG GB VU ZM`),
    source: { label: 'The Commonwealth', url: 'https://thecommonwealth.org/member-countries' },
  },
];

const TRACKED = new Set(TRACKED_COUNTRY_CODES);

export const trackedMembers = (g: CountryGroup): string[] => g.members.filter(c => TRACKED.has(c));
export const untrackedMembers = (g: CountryGroup): string[] => g.members.filter(c => !TRACKED.has(c));

export function getGroup(slug: string): CountryGroup | null {
  return COUNTRY_GROUPS.find(g => g.slug === slug) ?? null;
}

export function groupsFor(code: string): CountryGroup[] {
  const cc = code.toUpperCase();
  return COUNTRY_GROUPS.filter(g => g.members.includes(cc));
}

/** "Euro area countries", "Nordic countries" — sentence start or heading. */
export function groupHeading(g: CountryGroup): string {
  return `${g.adjective[0].toUpperCase()}${g.adjective.slice(1)} countries`;
}
