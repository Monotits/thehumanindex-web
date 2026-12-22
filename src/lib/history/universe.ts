/**
 * Country universe for the structural index: every World Bank economy
 * (aggregates excluded). Names, regions and income groups follow the World
 * Bank's FY2027 classification (July 2026). Regenerate / validate with
 *   node scripts/wb-economies.mjs --check | --fetch | --sql
 */

import { WB_ISO2_TO_ISO3 } from '../indicators/sources/worldBank';
import data from './wb-economies.json';

export const REGION_LABELS = {
  'east-asia-pacific': 'East Asia & Pacific',
  'europe-central-asia': 'Europe & Central Asia',
  'latin-america-caribbean': 'Latin America & Caribbean',
  'mena-ap': 'Middle East, North Africa, Afghanistan & Pakistan',
  'north-america': 'North America',
  'south-asia': 'South Asia',
  'sub-saharan-africa': 'Sub-Saharan Africa',
} as const;
export type RegionId = keyof typeof REGION_LABELS;
export const REGION_IDS = Object.keys(REGION_LABELS) as RegionId[];

export const INCOME_LABELS = {
  low: 'Low income',
  'lower-middle': 'Lower middle income',
  'upper-middle': 'Upper middle income',
  high: 'High income',
} as const;
export type IncomeId = keyof typeof INCOME_LABELS;
export const INCOME_IDS = Object.keys(INCOME_LABELS) as IncomeId[];

export interface Economy {
  iso2: string;
  iso3: string;
  name: string;
  region: RegionId;
  income: IncomeId;
}

export const ECONOMIES = data as Economy[];
const BY_ISO2 = new Map(ECONOMIES.map(e => [e.iso2, e]));

/** Countries with the full composite. Single source: the World Bank adapter's map. */
export const FULL_INDEX_CODES: ReadonlySet<string> = new Set(Object.keys(WB_ISO2_TO_ISO3));
export const STRUCTURAL_ONLY = ECONOMIES.filter(e => !FULL_INDEX_CODES.has(e.iso2));

export function economyFor(code: string): Economy | null {
  return BY_ISO2.get(code.toUpperCase()) ?? null;
}

export function isFullIndexCountry(code: string): boolean {
  return FULL_INDEX_CODES.has(code.toUpperCase());
}

export function isRegionId(v: string): v is RegionId {
  return v in REGION_LABELS;
}

/** ISO2 → regional-indicator emoji. */
export function flagFor(iso2: string): string {
  return String.fromCodePoint(...[...iso2.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}
