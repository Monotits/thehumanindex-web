/**
 * Public methodology & data changelog. Newest first. Every change that can
 * move a published number gets an entry. Version = methodology version of
 * the composite; data-only refreshes keep the version.
 */

export type ChangeKind = 'methodology' | 'data' | 'new' | 'fix';

export interface ChangeEntry {
  date: string;          // YYYY-MM-DD
  version: string;       // composite methodology version after the change
  kind: ChangeKind;
  title: string;
  detail: string;
  effect?: string;       // what moved, if anything
}

export const CURRENT_METHOD_VERSION = '2.4';

export const CHANGELOG: ChangeEntry[] = [
  {
    date: '2026-12-24', version: '2.4', kind: 'fix',
    title: 'EU, euro area and BRICS group pages withdrawn',
    detail:
      'We track 7 of 27 EU members, 5 of 21 euro area members and 4 of 11 BRICS members. An average over so few members is not a fair picture of the group, so these three pages are gone and their addresses redirect to the group index. ' +
      'The G7 (7 of 7), G20 (15 of 19), OECD (19 of 38) and NATO (12 of 32) pages remain, each stating how many members it covers.',
    effect: 'None on any score.',
  },
  {
    date: '2026-12-23', version: '2.4', kind: 'methodology',
    title: 'AI nervousness added to Technological; weight unchanged',
    detail:
      'New indicator: nervousness about AI, the share of online adults who agree that products and services using artificial intelligence make them nervous (Ipsos AI Monitor 2026, p. 15; 22 of 25 countries; 20% scores 0, 80% scores 100). The Technological domain now averages it with daily time online. ' +
      'The domain weights do not change: economic 28%, social 22%, mental 22%, technological 11%, environmental 17%. We had said Technological would return to its base weight with a second citable measure. We raised that bar to three indicators, because this one is an online opinion survey with a margin of error of about 3.5 to 5 points per country, and Norway, Switzerland and the UAE were not surveyed, so their technological score still rests on time online alone.',
    effect: 'Composite now uses 30 indicators. Expected from the scores live on 23 December: Brazil 38.7 → 35.8 (4th to 10th), Israel 32.6 → 30.1, South Africa 53.8 → 51.6, Argentina 43.1 → 40.9, Australia 30.8 → 32.7, Canada 34.4 → 36.3, United States 36.3 → 37.5, Türkiye 43.6 → 42.9. Poland moves from the moderate to the low band (25.6 → 24.5). Norway, Switzerland and the UAE do not change. The structural index has no technological domain and is not affected.',
  },
  {
    date: '2026-12-23', version: '2.3', kind: 'fix',
    title: 'Structural index: country rankings withdrawn, time series kept',
    detail:
      'One day after opening the structural index to all World Bank economies we removed its country ranking, regional rankings, group medians and stress bands. The 16 series and their bounds were calibrated on the 25 full-index countries. Elsewhere, young populations, low CO2, traditional biomass counted as renewable energy and under-reported suicide or alcohol use all read as low stress, so the order was not defensible: North Korea, for example, appeared among the least stressed countries. ' +
      'The index is now published as a per-country time series only. Country pages lead with the change over time, name the series that started or stopped being available, and flag inputs that sit at a bound of the scale.',
    effect: 'No score changed, in either index. Rankings, comparisons and group pages continue to use the full index for its 25 countries.',
  },
  {
    date: '2026-12-22', version: '2.3', kind: 'new',
    title: 'Country group averages',
    detail:
      'New pages for the G7, G20, EU, euro area, OECD, BRICS and NATO: member ranking, average composite and average per domain. Averages are unweighted means of the members we track, and each page says how many of the members that is.',
    effect: 'None on existing scores.',
  },
  {
    date: '2026-12-22', version: '2.3', kind: 'new',
    title: 'Structural index opened to every country with enough World Bank data',
    detail:
      'The historical structural index (hsi-3, World Bank series only) is now computed for all World Bank economies, not just the 25 with the full index. A country is scored when at least 12 of the 16 series and half of every domain have a value within the 5-year window; the rest get no score. New: a page per scored country, a structural ranking and rankings by region. Structural-only countries are labelled as such everywhere.',
    effect: 'None on existing scores. The full index still covers 25 countries, and their structural scores use the same method as before.',
  },
  {
    date: '2026-11-02', version: '2.3', kind: 'methodology',
    title: 'Technological domain at half weight while it has one indicator',
    detail:
      'After two untraceable technology indicators were retired, the Technological meta-index rests on daily screen time alone — a single survey item carrying a fifth of every score. Until a second citable measure exists it counts at half its base weight (20% → 10%), the same factor applied to stale data; the other domains are rescaled proportionally: economic 28%, social 22%, mental 22%, technological 11%, environmental 17%.',
    effect: 'South Africa 57.8 → 53.7, Argentina 47.0 → 43.1, Brazil 43.8 → 38.7, Japan 27.3 → 28.5. Türkiye moves to 2nd (43.7). Only South Africa remains in the elevated band.',
  },
  {
    date: '2026-11-02', version: '2.2', kind: 'methodology',
    title: 'Two untraceable indicators retired; four re-sourced',
    detail:
      'Digital addiction and automation exposure are no longer scored: no cross-country source exists for the values we had (no multi-country adult survey of problematic device use; the automation figures were a triangulation without per-country citations). The Technological meta-index now rests on daily screen time until citable measures are found. ' +
      'Air pollution now comes from the World Bank API (PM2.5 population-weighted exposure, IHME GBD 2023) and updates automatically. ' +
      'Life satisfaction: World Happiness Report 2026 (2023–2025 average) instead of OECD Better Life 2024. ' +
      'Loneliness: Gallup World Poll 2023 ("lonely a lot of yesterday"), all 25 countries. ' +
      'Social trust: EVS/WVS wave 7 (fieldwork 2017–2022) via Our World in Data; Israel, South Africa and the UAE have no wave-7 value and were dropped.',
    effect: 'Composite now uses 29 indicators. Scores move on the next daily refresh; the historical index (hsi-3) gains air pollution.',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'data',
    title: 'Depression and anxiety: IHME GBD 2023',
    detail: 'Age-standardized prevalence from the Global Burden of Disease 2023 round (was GBD 2021). Anxiety values above the 10% normalization bound (e.g. Netherlands 12.4%) score 100.',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'new',
    title: 'Live layer: geopolitical risk and policy uncertainty',
    detail:
      'Two monthly signals join the live layer: the Caldara–Iacoviello Geopolitical Risk index (22 countries) and the Economic Policy Uncertainty index (14 countries). Scored as momentum of the 3-month average on a log scale against each country’s own history, at 0.75 weight.',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'data',
    title: 'Survey and report indicators refreshed to their latest editions',
    detail:
      'Daily stress: Gallup State of the Global Workplace 2026 (fieldwork 2025), all 25 countries. ' +
      'Screen time: DataReportal Digital 2025 — the last edition with a comparable daily-internet-time measure (Digital 2026 switched to a weekly media sum). ' +
      "Long working hours: OECD How's Life? 2026 (2025 data) for 20 countries. " +
      'Crude divorce rate: latest official national figures (2020–2025) for 21 countries. ' +
      'Values with no traceable source (long hours for JP, KR, SG, AE, IN; divorce for FR, IN, AR, AE) were removed rather than kept.',
    effect: 'Canada 15th → 10th (daily stress 47% → 58%); Türkiye 47.0 → 48.3; India 13th → 16th. Top five unchanged.',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'methodology',
    title: 'Government debt and temperature anomaly now update automatically',
    detail:
      'Government debt comes from the IMF World Economic Outlook (completed years only) and temperature anomaly from ERA5 via the World Bank Climate Change Knowledge Portal (latest year minus the 1951–1980 mean). Both are fetched daily; the previous hand-entered values remain as a cross-check.',
    effect: 'Temperature anomalies rose for most countries (e.g. Norway 2.0 → 3.3 °C, Türkiye 1.5 → 2.1 °C).',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'methodology',
    title: 'Source outages no longer move the composite',
    detail:
      'When a source fails for a day, its indicators keep their most recent value (up to 7 days) instead of dropping out of the score. Static survey values are never carried this way.',
    effect: 'Removes the one-day spikes visible in 90-day charts.',
  },
  {
    date: '2026-11-02', version: '2.1', kind: 'new',
    title: 'Survey dependence disclosed on every country page',
    detail:
      'Each country shows the share of its score that comes from annual surveys and reports, with edition years, and /data-sources lists every edition in use and whether a newer one is due.',
  },
  {
    date: '2026-11-02', version: '2.0', kind: 'new',
    title: 'Historical series since 2000, score drivers, embeds, citations, CSV',
    detail:
      'Historical structural index (World Bank indicators only, carried forward up to 5 years), per-indicator decomposition of each country’s gap to the average, embeddable country cards, APA/BibTeX citations and CSV downloads (derived scores and openly licensed inputs only).',
  },
  {
    date: '2026-11-02', version: '2.0', kind: 'new',
    title: 'Live layer',
    detail:
      'A separate, faster score from monthly unemployment and inflation, daily exchange rates, job postings and disaster alerts, each scaled by the country’s own historical volatility (50 = a normal period). Shown next to the composite, not mixed into it.',
  },
  {
    date: '2026-11-02', version: '2.0', kind: 'fix',
    title: '“Last update” no longer implies fresh data',
    detail:
      'The label showed when the pipeline last ran, not when the data last changed. It now reads “Pipeline checked”, and a release calendar shows when each source publishes next.',
  },
];

/** Date (YYYY-MM-DD) of the newest methodology change. */
export function latestMethodologyChange(): string | null {
  return CHANGELOG.filter(e => e.kind === 'methodology').map(e => e.date).sort().pop() ?? null;
}
