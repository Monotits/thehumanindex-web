/**
 * Topic hub catalog.
 *
 * Topics are user-facing curated lenses ('AI & Jobs', 'Housing',
 * 'Mental Health') that map to one or more underlying meta-indexes
 * and indicators. Each entry defines:
 *   - SEO slug, title, subheading
 *   - The headline indicator (primary signal) for the hub
 *   - Additional related indicators
 *   - The dominant meta-index for the hub
 *   - Pulse keyword hints for related-article matching
 *
 * Adding an entry here automatically generates a new /topics/[slug]
 * page via generateStaticParams.
 */

import type { MetaIndex } from './tokens';
import { COUNTRY_COUNT } from '@/lib/siteFacts';

export interface TopicEntry {
  slug: string;
  title: string;
  subhead: string;
  description: string;
  headlineIndicator: string;
  relatedIndicators: string[];
  meta: MetaIndex;
  pulseKeywords: string[];
  emoji: string;
}

export const TOPIC_CATALOG: TopicEntry[] = [
  {
    slug: 'ai-and-jobs',
    title: 'AI & jobs',
    subhead: `Labour-market strain across ${COUNTRY_COUNT} countries — what the data can and cannot say about AI.`,
    description:
      `Unemployment and youth unemployment across ${COUNTRY_COUNT} countries, plus Live job-postings momentum. We do not score AI or automation exposure by country: no citable cross-country source exists.`,
    // automation_exposure was deactivated (migration 034: no citable source);
    // the topic leads with the labour-market outcome until one exists.
    headlineIndicator: 'unemployment_rate',
    relatedIndicators: ['youth_unemployment_rate'],
    meta: 'economic',
    pulseKeywords: ['ai', 'automation', 'displacement', 'jobs', 'labor', 'workforce'],
    emoji: '🤖',
  },
  {
    slug: 'housing',
    title: 'Housing',
    subhead: 'Where housing affordability is breaking — and where it still holds.',
    description:
      `Live housing affordability and cost-of-living data across ${COUNTRY_COUNT} countries. Headline ratios, country rankings, and editorial framing.`,
    headlineIndicator: 'housing_affordability',
    relatedIndicators: ['gini_index', 'inflation_rate'],
    meta: 'economic',
    pulseKeywords: ['housing', 'rent', 'affordability', 'mortgage', 'real estate'],
    emoji: '🏠',
  },
  {
    slug: 'mental-health',
    title: 'Mental health',
    subhead: 'Anxiety, depression, suicide, loneliness — measured at the population level.',
    description:
      `The mental health signals we track across ${COUNTRY_COUNT} countries: suicide rate, depression, anxiety, loneliness, life satisfaction.`,
    headlineIndicator: 'depression_prevalence',
    relatedIndicators: ['anxiety_prevalence', 'suicide_rate', 'loneliness', 'life_satisfaction'],
    meta: 'mental',
    pulseKeywords: ['mental', 'depression', 'anxiety', 'suicide', 'loneliness', 'wellbeing'],
    emoji: '🧠',
  },
  {
    slug: 'climate',
    title: 'Climate & environment',
    subhead: 'Heat, water stress, emissions, air quality — the accumulating tail risk.',
    description:
      `Environmental stress indicators across ${COUNTRY_COUNT} countries: temperature anomaly, water stress, air pollution, emissions intensity, renewable share.`,
    headlineIndicator: 'temperature_anomaly',
    relatedIndicators: ['water_stress', 'air_pollution', 'renewable_energy_pct', 'co2_per_capita'],
    meta: 'environmental',
    pulseKeywords: ['climate', 'temperature', 'air', 'water', 'environment', 'emissions'],
    emoji: '🌡️',
  },
  {
    slug: 'inequality',
    title: 'Inequality',
    subhead: 'How concentrated are wealth and opportunity — and what does that mean for stability.',
    description:
      `Income inequality across ${COUNTRY_COUNT} countries: Gini coefficients and the labour-market signals around them.`,
    headlineIndicator: 'gini_index',
    relatedIndicators: ['unemployment_rate', 'youth_unemployment_rate'],
    meta: 'economic',
    pulseKeywords: ['inequality', 'gini', 'wealth', 'income', 'distribution'],
    emoji: '📊',
  },
  {
    slug: 'social-trust',
    title: 'Social trust & cohesion',
    subhead: 'Interpersonal trust, loneliness, safety — the social fabric, measured.',
    description:
      `The social cohesion signals we track across ${COUNTRY_COUNT} countries: interpersonal trust, loneliness, homicide and long working hours.`,
    headlineIndicator: 'social_trust',
    relatedIndicators: ['loneliness', 'homicide_rate', 'work_life_balance'],
    meta: 'social',
    pulseKeywords: ['trust', 'social', 'cohesion', 'civic', 'unrest', 'institutions'],
    emoji: '🤝',
  },
];

export function getTopicEntry(slug: string): TopicEntry | null {
  return TOPIC_CATALOG.find((e) => e.slug === slug) ?? null;
}
