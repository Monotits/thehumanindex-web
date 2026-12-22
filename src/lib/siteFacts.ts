/**
 * Site facts: the ONE place that says how many indicators, countries and
 * sources The Human Index has. Copy, metadata, JSON-LD and share cards must
 * read these constants; never type the number.
 *
 * Import-free on purpose (safe for edge routes and client components).
 *
 * Retiring or adding an indicator = migration + adapter/seed + this list.
 * `npm run check:regressions` fails when this list disagrees with the active
 * adapters or the migrations, or when a hardcoded count reappears in src.
 */

/** Indicators with active = true in the `indicators` table (migration 038 on). */
export const ACTIVE_INDICATOR_IDS = [
  // Economic
  'unemployment_rate',
  'youth_unemployment_rate',
  'gini_index',
  'housing_affordability',
  'inflation_rate',
  'gdp_growth_rate',
  'gov_debt_pct_gdp',
  'age_dependency_ratio',
  // Social
  'fertility_rate',
  'divorce_rate',
  'social_trust',
  'loneliness',
  'work_life_balance',
  'adolescent_fertility_rate',
  'homicide_rate',
  // Mental
  'depression_prevalence',
  'anxiety_prevalence',
  'burnout',
  'suicide_rate',
  'life_expectancy',
  'mortality_rate_under5',
  'alcohol_consumption_per_capita',
  'life_satisfaction',
  // Technological
  'screen_time',
  'ai_nervousness',
  // Environmental
  'temperature_anomaly',
  'water_stress',
  'air_pollution',
  'co2_per_capita',
  'renewable_energy_pct',
] as const;

export const INDICATOR_COUNT: number = ACTIVE_INDICATOR_IDS.length;

type Continent = 'Africa' | 'Asia' | 'Europe' | 'North America' | 'Oceania' | 'South America';

/** Countries with active = true in the `countries` table. */
export const TRACKED_COUNTRIES: Record<string, Continent> = {
  AR: 'South America', AU: 'Oceania', BR: 'South America', CA: 'North America', FR: 'Europe',
  DE: 'Europe', IN: 'Asia', IL: 'Asia', IT: 'Europe', JP: 'Asia', MX: 'North America',
  NL: 'Europe', NZ: 'Oceania', NO: 'Europe', PL: 'Europe', SG: 'Asia', ZA: 'Africa',
  KR: 'Asia', ES: 'Europe', SE: 'Europe', CH: 'Europe', TR: 'Europe', AE: 'Asia',
  GB: 'Europe', US: 'North America',
};

export const TRACKED_COUNTRY_CODES: string[] = Object.keys(TRACKED_COUNTRIES);
export const COUNTRY_COUNT: number = TRACKED_COUNTRY_CODES.length;
export const CONTINENT_COUNT: number = new Set(Object.values(TRACKED_COUNTRIES)).size;

/**
 * Organizations whose published data feeds the composite or the Live layer.
 * Drives the footer's "Powered by" row and the source count on /dataset.
 * Update it together with src/lib/indicators/sources and src/lib/live/sources.
 */
export const DATA_PUBLISHERS = [
  'World Bank',
  'Eurostat',
  'OECD',
  'IMF',
  'ERA5 / Copernicus',
  'IHME GBD',
  'Gallup',
  'World Happiness Report',
  'EVS / WVS',
  'DataReportal',
  'Ipsos',
  'WRI Aqueduct',
  'UN Demographic Yearbook',
  // Live layer
  'ECB',
  'Indeed Hiring Lab',
  'GDACS',
  'Geopolitical Risk Index',
  'Economic Policy Uncertainty',
] as const;

export const PUBLISHER_COUNT: number = DATA_PUBLISHERS.length;
