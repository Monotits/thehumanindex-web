/**
 * Zero-dependency regression checks for the trust-critical pure functions.
 * Run: npm run check:regressions
 * (compiles the few TS modules it needs into a temp dir with the repo's tsc)
 */
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const out = mkdtempSync(path.join(tmpdir(), 'thi-reg-'));
const files = [
  'src/lib/ui/markdown.ts',
  'src/lib/ui/tokens.ts',
  'src/lib/indicators/composeMetaIndex.ts',
  'src/lib/indicators/adapterRegistry.ts',
  'src/lib/research/publishable.ts',
  'src/lib/siteFacts.ts',
  'src/lib/pulse/weeks.ts',
  'src/lib/ui/sourceHealth.ts',
  'src/lib/indicators/sources/eurostat.ts',
  'src/lib/indicators/sources/worldBank.ts',
  'src/lib/indicators/sources/imfWeo.ts',
  'src/lib/indicators/sources/era5Temperature.ts',
  'src/lib/indicators/sources/oecdHousing.ts',
  'src/lib/indicators/sources/referenceSeed.ts',
  'src/lib/history/snapshot.ts',
  'src/lib/history/structuralPipeline.ts',
  'src/lib/history/profile.ts',
  'src/lib/groups/catalog.ts',
  'src/lib/groups/derive.ts',
  'src/lib/layoffs.ts',
  'src/lib/decompose/index.ts',
  'src/lib/pulse/scoreNote.ts',
  'src/lib/live/pipeline.ts',
];
(async () => {
try {
  try {
    execFileSync(
      path.join(root, 'node_modules/.bin/tsc'),
      [...files, '--outDir', out, '--rootDir', '.', '--resolveJsonModule', '--module', 'commonjs', '--target', 'es2020',
        '--skipLibCheck', '--esModuleInterop', '--noEmitOnError', 'false'],
      { cwd: root, stdio: 'pipe' },
    );
  } catch { /* type noise from path aliases is irrelevant; JS is still emitted */ }

  const { renderMarkdown } = require(path.join(out, 'src/lib/ui/markdown.js'));
  const { freshnessFor } = require(path.join(out, 'src/lib/ui/tokens.js'));
  const { composeCountryScores, freshnessWeightFactor } = require(path.join(out, 'src/lib/indicators/composeMetaIndex.js'));
  const { adapterPriority } = require(path.join(out, 'src/lib/indicators/adapterRegistry.js'));
  const { isPublishable, effectiveStatus } = require(path.join(out, 'src/lib/research/publishable.js'));

  const yearsAgo = (y) => new Date(Date.now() - y * 365.25 * 864e5).toISOString();

  // 1. Markdown parser always terminates (indented list used to hang forever)
  for (const src of ['  - item', 'a\n  - x\n    - y', '  1. one', '  -', '####', ' > q', '\t* t']) {
    const t = Date.now();
    renderMarkdown(src);
    assert.ok(Date.now() - t < 200, `markdown slow/hung on ${JSON.stringify(src)}`);
  }
  assert.equal(renderMarkdown('  - item'), '<ul><li>item</li></ul>');

  // 2. Future reference dates are never "fresh"
  assert.equal(freshnessFor('2031-12-31'), null);
  assert.equal(freshnessFor(yearsAgo(1)), 'fresh');
  assert.equal(freshnessFor(yearsAgo(4)), 'stale');
  assert.equal(freshnessFor(yearsAgo(6)), 'very_stale');

  // 3. Stale-data policy matches /methodology
  assert.equal(freshnessWeightFactor(yearsAgo(1)), 1);
  assert.equal(freshnessWeightFactor(yearsAgo(2.5)), 1);
  assert.equal(freshnessWeightFactor(yearsAgo(4)), 0.5);
  assert.equal(freshnessWeightFactor(yearsAgo(6)), 0);
  assert.equal(freshnessWeightFactor('2031-12-31'), 0);

  const ind = (id, meta) => ({ id, meta_index: meta, weight_within_meta: 1 });
  const m = (indicatorId, normalizedValue, referenceDate) => ({
    countryCode: 'TR', indicatorId, rawValue: normalizedValue, normalizedValue, referenceDate, adapterId: 'worldBank',
  });
  const [c] = composeCountryScores(
    [m('a', 100, yearsAgo(1)), m('b', 0, yearsAgo(4)), m('c', 0, yearsAgo(7)), m('d', 0, '2031-12-31')],
    [ind('a', 'economic'), ind('b', 'economic'), ind('c', 'economic'), ind('d', 'economic')],
    ['TR'],
  );
  const econ = c.metaIndexes.find((x) => x.metaIndex === 'economic');
  // (100*1 + 0*0.5) / 1.5 = 66.7 — very stale + future contribute nothing
  assert.equal(econ.value, 66.7);
  assert.equal(econ.indicatorsWithData, 2);
  assert.equal(econ.rawData.excluded.length, 2);
  // score is reproducible from the recorded contributors
  const re = econ.rawData.contributors.reduce((s, x) => s + x.normalizedValue * x.weight, 0) /
    econ.rawData.contributors.reduce((s, x) => s + x.weight, 0);
  assert.equal(Math.round(re * 10) / 10, econ.value);

  // 3b. The displayed weights are the computed weights, and sum to 1
  const { DEFAULT_META_WEIGHTS } = require(path.join(out, 'src/lib/indicators/composeMetaIndex.js'));
  const { META_WEIGHT } = require(path.join(out, 'src/lib/ui/tokens.js'));
  assert.deepEqual(META_WEIGHT, DEFAULT_META_WEIGHTS);
  assert.ok(Math.abs(Object.values(DEFAULT_META_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);

  // 4. Source priority: retired adapters can never outrank live ones
  assert.ok(adapterPriority('eurostat') < adapterPriority('worldBank'));
  assert.ok(adapterPriority('worldBank') < adapterPriority('imf')); // imf retired (HTTP 403)
  assert.ok(adapterPriority('referenceSeed') < adapterPriority('nasaGiss'));
  assert.ok(adapterPriority('nasaGiss') < adapterPriority('made-up'));

  // 5. Research publication gate
  assert.equal(isPublishable({ title: 'Housing in Spain', excerpt: 'x', related_indicators: ['housing_affordability'] }), true);
  assert.equal(isPublishable({ title: 'x', excerpt: 'AI job anxiety at 79.8', related_indicators: [] }), false);
  assert.equal(isPublishable({ title: 'x', excerpt: 'y', related_indicators: ['ai_job_anxiety'] }), false);
  assert.equal(effectiveStatus({ status: 'retracted', title: 'x' }), 'retracted');
  assert.equal(isPublishable({ status: 'under_review', title: 'x', excerpt: 'y' }), false);

  // 6. One source of truth for indicator / country counts
  const facts = require(path.join(out, 'src/lib/siteFacts.js'));
  const { ACTIVE_ADAPTER_IDS } = require(path.join(out, 'src/lib/indicators/adapterRegistry.js'));
  const provided = new Set();
  for (const id of ACTIVE_ADAPTER_IDS) {
    // Convention: adapter id 'x' lives in sources/x.ts (era5Cckp is the exception).
    const mod = require(path.join(out, `src/lib/indicators/sources/${id === 'era5Cckp' ? 'era5Temperature' : id}.js`));
    const adapter = Object.values(mod).find(v => v && v.id === id && v.providedIndicators);
    assert.ok(adapter, `adapter ${id} not found`);
    adapter.providedIndicators.forEach(i => provided.add(i));
  }
  assert.deepEqual([...facts.ACTIVE_INDICATOR_IDS].sort(), [...provided].sort(),
    'siteFacts.ACTIVE_INDICATOR_IDS disagrees with the indicators served by the active adapters');

  // An indicator whose latest migration says active = false must not be listed.
  const migDir = path.join(root, 'supabase/migrations');
  const active = new Map();
  for (const f of readdirSync(migDir).sort()) {
    const sql = readFileSync(path.join(migDir, f), 'utf8').replace(/--.*$/gm, '');
    for (const [, on, where] of sql.matchAll(/UPDATE\s+indicators\s+SET\s+active\s*=\s*(true|false)\s+WHERE\s+id\s*(?:=|IN)([^;]*);/gi)) {
      for (const [, id] of where.matchAll(/'([a-z0-9_]+)'/g)) active.set(id, on.toLowerCase() === 'true');
    }
  }
  assert.ok(active.has('digital_addiction'), 'migration scan found nothing; the pattern needs updating');
  for (const [id, on] of active) {
    assert.equal(facts.ACTIVE_INDICATOR_IDS.includes(id), on, `siteFacts disagrees with migrations on ${id}`);
  }

  // Technological stays at half weight until it has enough indicators.
  const { DEFAULT_META_WEIGHTS: W, TECHNOLOGICAL_FULL_WEIGHT_MIN_INDICATORS: MIN_TECH } =
    require(path.join(out, 'src/lib/indicators/composeMetaIndex.js'));
  const allSql = readdirSync(migDir).map((f) => readFileSync(path.join(migDir, f), 'utf8')).join('\n');
  const techIds = facts.ACTIVE_INDICATOR_IDS.filter((id) => new RegExp(`\\('${id}',\\s*'technological'`).test(allSql));
  assert.ok(techIds.includes('screen_time'), 'technological indicator scan found nothing; the pattern needs updating');
  assert.equal(W.technological, techIds.length >= MIN_TECH ? 0.20 : 0.11,
    `technological weight does not fit its ${techIds.length} indicators`);

  // Hardcoded counts. Subset counts ("16 indicators" from the World Bank) stay
  // legal, so only counts of 20 or more are compared.
  // The changelog is history and is not checked.
  const texts = readdirSync(path.join(root, 'src'), { recursive: true })
    .map(f => path.join('src', String(f)))
    .filter(f => /\.(tsx?|json)$/.test(f) && !f.endsWith(path.join('changelog', 'entries.ts')));
  texts.push('public/llms.txt', 'releases/README.template.md');
  const bad = [];
  for (const f of texts) {
    // Join wrapped lines ("across 29\n> indicators") before matching.
    const text = readFileSync(path.join(root, f), 'utf8').replace(/\n[ \t]*(?:>|\*|\/\/)?[ \t]*/g, ' ');
    for (const m of text.matchAll(/\b(\d+)[ -](?:[a-z]+ )?(?:indicators?|indikatör)\b|\b(?:Indicators|İndikatörler) \((\d+)\)/gi)) {
      const n = Number(m[1] ?? m[2]);
      if (n >= 20 && n < 100 && n !== facts.INDICATOR_COUNT) bad.push(`${f}: "${m[0]}"`);
    }
    for (const m of text.matchAll(/\b(?:across|all) (\d+) (?:tracked )?countries\b|\bCountries \((\d+)\)|\b(\d+) countries · /gi)) {
      if (Number(m[1] ?? m[2] ?? m[3]) !== facts.COUNTRY_COUNT) bad.push(`${f}: "${m[0]}"`);
    }
  }
  assert.deepEqual(bad, [], `counts that disagree with siteFacts (${facts.INDICATOR_COUNT} indicators, ${facts.COUNTRY_COUNT} countries)`);

  // 7. Pulse archive: one entry per country and covered week
  const { coveredWeek, pulseDateLabel, dedupePulses } = require(path.join(out, 'src/lib/pulse/weeks.js'));
  const pulse = (slug, country_code, published_at) => ({ slug, country_code, published_at });
  const DEC1 = '2026-12-01T09:00:00Z';
  assert.equal(coveredWeek(pulse('weekly-pulse-us-2026-w47', 'US', DEC1)), '2026-11-16');
  assert.equal(coveredWeek(pulse('weekly-pulse-jp-2026-11-20', 'JP', DEC1)), '2026-11-16');
  assert.equal(coveredWeek(pulse('italy-it-heat-energy-debt-pulse', 'IT', DEC1)), null);
  // A slug week later than the publish date is a generator slip, not a covered week.
  assert.equal(coveredWeek(pulse('x-us-2026-w52', 'US', DEC1)), '2026-11-30');
  assert.equal(coveredWeek(pulse('x-us-2027-w01', 'US', '2027-01-05T00:00:00Z')), '2027-01-04');
  assert.equal(pulseDateLabel(pulse('weekly-pulse-us-2026-w47', 'US', DEC1)), 'Week of Nov 16, 2026');
  assert.equal(pulseDateLabel(pulse('italy-it-heat-energy-debt-pulse', 'IT', DEC1)), 'Dec 1, 2026');
  assert.deepEqual(
    dedupePulses([
      pulse('weekly-pulse-us-2026-w47', 'US', DEC1),
      pulse('weekly-pulse-tr-2026-w38', 'TR', '2026-09-16T08:00:00Z'),
      pulse('weekly-pulse-tr-2026-09-16', 'TR', '2026-09-16T09:00:00Z'),
      pulse('weekly-pulse-us-2026-w49', 'US', DEC1),
      pulse('italy-it-heat-energy-debt-pulse', 'IT', DEC1),
      pulse('italy-it-climate-debt-pulse-2026-w49', 'IT', DEC1),
    ]).map(p => p.slug),
    ['italy-it-heat-energy-debt-pulse', 'weekly-pulse-us-2026-w49', 'italy-it-climate-debt-pulse-2026-w49',
      'weekly-pulse-us-2026-w47', 'weekly-pulse-tr-2026-09-16'],
  );

  // 8. Source health: adapters the pipeline stopped calling are not "active"
  const { splitSources } = require(path.join(out, 'src/lib/ui/sourceHealth.js'));
  const h = (source, status, last_attempt_at) => ({ source, status, last_attempt_at });
  const split = splitSources([
    h('v2:worldBank', 'ok', '2026-12-22T06:30:00Z'), h('live:gdacs', 'failed', '2026-12-22T08:00:00Z'),
    h('v2:imf', 'failed', '2026-07-20T06:30:00Z'), h('ACLED', 'degraded', '2026-11-10T06:00:00Z'),
  ]);
  assert.deepEqual(split.active.map(r => r.source), ['v2:worldBank', 'live:gdacs']);
  assert.deepEqual(split.retired.map(r => r.source), ['ACLED', 'v2:imf']);

  {
  // 9. Structural index: universe, coverage gate, composition, within-country change
  const lib = (f) => require(path.join(out, `src/lib/history/${f}.js`));
  const { passesCoverage, DOMAIN_INPUTS, HSI_INPUTS_TOTAL } = lib('coverage');
  const { ECONOMIES, STRUCTURAL_ONLY, FULL_INDEX_CODES, economyFor } = lib('universe');
  const { INDICATOR_TO_WB_CODE } = require(path.join(out, 'src/lib/indicators/sources/worldBank.js'));
  assert.equal(Object.keys(INDICATOR_TO_WB_CODE).length, HSI_INPUTS_TOTAL);
  assert.equal(Object.values(DOMAIN_INPUTS).reduce((a, b) => a + b, 0), HSI_INPUTS_TOTAL);
  assert.equal(new Set(ECONOMIES.map((e) => e.iso2)).size, ECONOMIES.length);
  assert.equal(STRUCTURAL_ONLY.length + FULL_INDEX_CODES.size, ECONOMIES.length); // all full-index countries are in the list
  // Every structural-only economy is registered by the migration (FK of historical_*), no full-index one is
  const sql = require('node:fs').readFileSync(path.join(root, 'supabase/migrations/037_structural_universe.sql'), 'utf8');
  const listed = new Set([...sql.matchAll(/^  \('([A-Z]{2})'/gm)].map((x) => x[1]));
  assert.deepEqual([...listed].sort(), STRUCTURAL_ONLY.map((e) => e.iso2).sort());

  const cov = (economic, social, mental, environmental) => ({
    economic: { value: 1, with_data: economic }, social: { value: 1, with_data: social },
    mental: { value: 1, with_data: mental }, environmental: { value: 1, with_data: environmental },
  });
  assert.equal(passesCoverage(cov(6, 3, 4, 3)), true);
  assert.equal(passesCoverage(cov(5, 2, 3, 2)), true);   // 12, every domain ≥ half
  assert.equal(passesCoverage(cov(4, 2, 3, 2)), false);  // 11
  assert.equal(passesCoverage(cov(6, 3, 1, 3)), false);  // 13, but mental rests on 1 of 4
  assert.equal(passesCoverage(cov(6, 1, 4, 3)), false);  // social rests on 1 of 3
  assert.equal(passesCoverage({}), false);

  const DOMAIN_OF = {
    unemployment_rate: 'economic', youth_unemployment_rate: 'economic', gini_index: 'economic', inflation_rate: 'economic', gdp_growth_rate: 'economic', age_dependency_ratio: 'economic',
    fertility_rate: 'social', adolescent_fertility_rate: 'social', homicide_rate: 'social',
    suicide_rate: 'mental', life_expectancy: 'mental', mortality_rate_under5: 'mental', alcohol_consumption_per_capita: 'mental',
    air_pollution: 'environmental', co2_per_capita: 'environmental', renewable_energy_pct: 'environmental',
  };
  const reg = Object.entries(DOMAIN_OF).map(([id, meta_index]) => ({ id, meta_index, weight_within_meta: 1, active: true }));
  const { composeStructural } = lib('structuralPipeline');
  const VALUE = { economic: 50, social: 20, mental: 30, environmental: 40 };
  const obs = (cc, ids, year) => ids.map((id) => ({ countryCode: cc, indicatorId: id, year, rawValue: 1, normalizedValue: VALUE[DOMAIN_OF[id]] }));
  const allIds = Object.keys(DOMAIN_OF);
  const composed = composeStructural([...obs('KE', allIds, 2015), ...obs('AD', allIds.slice(0, 5), 2015)], reg, ['KE', 'AD'], 2025);
  const at = (cc, y) => composed.find((s) => s.countryCode === cc && s.year === y);
  // (50*.28 + 20*.22 + 30*.22 + 40*.17) / .89 = 35.7 — technological absent, weights rescaled
  assert.equal(at('KE', 2015).composite, 35.7);
  assert.equal(at('KE', 2020).composite, 35.7);  // carried 5 years
  assert.equal(at('KE', 2021).composite, null);  // dropped after 5
  assert.equal(at('KE', 2014).composite, null);  // never back-filled
  assert.equal(at('AD', 2015).composite, null);  // 5 of 16 inputs → no score

  const { buildSnapshot, contiguousTail } = lib('snapshot');
  const sr = (country_code, year, composite) => ({ country_code, year, composite, meta: cov(6, 3, 4, 3) });
  assert.equal(buildSnapshot([sr('US', 2025, 30), sr('TR', 2025, 40)]), null); // structural backfill not run → nothing published
  const snap = buildSnapshot([sr('US', 2026, 31), sr('US', 2025, 30), sr('KE', 2025, 40), sr('GH', 2025, 40), sr('UG', 2025, 35), sr('XX', 2025, 90)]);
  assert.equal(snap.year, 2025);  // last year BOTH groups have
  // Alphabetical, and no score to sort by: structural levels are not comparable between countries.
  assert.deepEqual(snap.rows.map((r) => r.iso2), ['GH', 'KE', 'UG', 'US']);
  assert.deepEqual(Object.keys(snap.rows[0]).sort(), ['full', 'income', 'iso2', 'iso3', 'name', 'region']);
  assert.equal(snap.count, 4);
  assert.deepEqual(contiguousTail([{ year: 2021, composite: 1 }, { year: 2023, composite: 1 }, { year: 2024, composite: 1 }], 2024).map((p) => p.year), [2023, 2024]);
  assert.equal(economyFor('ke').iso3, 'KEN');

  // 9b. A missing input is missing, never a neutral 50
  const { domainScore } = lib('coverage');
  const P = lib('profile');
  const one = (id, value, year = 2020) => ({ countryCode: 'KE', indicatorId: id, year, rawValue: 1, normalizedValue: value });
  const others = allIds.filter((id) => DOMAIN_OF[id] !== 'social').map((id) => one(id, 10));
  const social = (...o) => composeStructural([...others, ...o], reg, ['KE'], 2020).find((s) => s.year === 2020);
  const twoOfThree = social(one('fertility_rate', 20), one('adolescent_fertility_rate', 30));
  assert.deepEqual(twoOfThree.meta.social, { value: 25, with_data: 2, total: 3 }); // homicide left out, not (20 + 30 + 50) / 3
  assert.equal(domainScore(twoOfThree.meta, 'social'), 25);
  const atBounds = social(one('fertility_rate', 0), one('adolescent_fertility_rate', 100));
  assert.equal(atBounds.meta.social.value, 50);            // the published 50.0s: two inputs at opposite bounds
  assert.equal(atBounds.meta.social.with_data, 2);
  const oneOfThree = social(one('fertility_rate', 20));
  assert.equal(domainScore(oneOfThree.meta, 'social'), null); // not enough data …
  assert.equal(oneOfThree.composite, null);                   // … and no composite
  const none = social();
  assert.equal(none.meta.social.value, null);
  assert.equal(none.composite, null);
  assert.equal(social(one('fertility_rate', null), one('adolescent_fertility_rate', 30)).meta.social.with_data, 1);
  assert.equal(domainScore({}, 'social'), null);

  // 9c. Bounds are flagged on the stress scale, inverted series included
  const b = (low, high, normalize_invert) => ({ normalize_low: low, normalize_high: high, normalize_invert });
  assert.equal(P.boundOf(108, b(5, 60, false)), 'upper');
  assert.equal(P.boundOf(5, b(5, 60, false)), 'lower');
  assert.equal(P.boundOf(6, b(5, 60, false)), null);
  assert.equal(P.boundOf(4.1, b(2.1, 1, true)), 'lower');  // high fertility reads as 0 stress
  assert.equal(P.boundOf(0, b(60, 5, true)), 'upper');     // no renewables reads as 100

  // 9d. Change over time, and the like-for-like change when the series set differs
  const gini = one('gini_index', 100, 2020);
  const base2010 = allIds.filter((id) => id !== 'gini_index').map((id) => one(id, VALUE[DOMAIN_OF[id]], 2010));
  const now2020 = base2010.map((o) => ({ ...o, year: 2020 }));
  const series = [...base2010, ...now2020, gini];
  const pts = composeStructural(series, reg, ['KE'], 2020).filter((s) => s.year === 2010 || s.year === 2020);
  const [hz] = P.horizons(pts, series, reg);
  assert.deepEqual([hz.from, hz.to, hz.added, hz.dropped], [2010, 2020, ['gini_index'], []]);
  assert.ok(hz.change > 0);
  assert.deepEqual(hz.same, { change: 0, series: 15 });     // nothing but the new series moved
  assert.equal(P.changeSentence('Kenya', { ...hz, start: 30, end: 26.8, change: -3.2, same: null }),
    "Kenya's structural index is down 3.2 points since 2010 (30.0 in 2010, 26.8 in 2020).");
  assert.equal(P.changeWords(0.04), 'unchanged');
  assert.equal(P.signed(-0.04), '0.0');

  // 9e. No cross-country ordering or band label may come back to the structural index
  const fs = require('node:fs');
  const under = (d) => readdirSync(path.join(root, d), { recursive: true }).map((f) => path.join(d, String(f))).filter((f) => /\.(tsx?|cjs)$/.test(f));
  const structuralFiles = [
    ...under('src/components/structural'), ...under('src/app/countries/structural'), ...under('src/lib/history'),
    'src/lib/share/structuralCard.tsx', 'src/components/history/AnnualHistoryChart.tsx', 'src/components/compare/CompareHistoryChart.tsx',
    'src/app/api/cron/history/structural/route.ts',
  ];
  const FORBIDDEN = /\brank(?:s|ed|ing|ings)?\b|\bordinal\b|(?:most|least|more|less)[ -]stressed|\bmedian|\bpeer|top[ -]10|bandFor|BAND_LABELS|StressBand|--band-|\b(?:low|moderate|elevated|high|critical) (?:band|stress)\b/i;
  const back = [];
  for (const f of structuralFiles) {
    assert.ok(fs.existsSync(path.join(root, f)), `${f} moved: update this check`);
    readFileSync(path.join(root, f), 'utf8').split('\n').forEach((line, i) => { if (FORBIDDEN.test(line.replace('@/lib/share/rankings', ''))) back.push(`${f}:${i + 1}: ${line.trim()}`); });
  }
  assert.deepEqual(back, [], 'the structural index must not order countries or label a level');
  const llms = readFileSync(path.join(root, 'public/llms.txt'), 'utf8');
  assert.doesNotMatch(llms, /structural (?:index )?rank/i);
  assert.match(llms, /not comparable between countries/);
  // The standing note is on every surface that shows a structural level
  for (const f of ['src/components/structural/StructuralCountryPage.tsx', 'src/app/countries/structural/page.tsx', 'src/app/country/[code]/page.tsx']) {
    assert.match(readFileSync(path.join(root, f), 'utf8'), /\{LEVEL_NOTE\}/, f);
  }
  assert.match(P.LEVEL_NOTE, new RegExp(`^Levels are not comparable between countries: the bounds were calibrated on the ${facts.COUNTRY_COUNT} full-index countries`));
  }

  {
  // 10. Country groups: membership sanity and averages
  const { COUNTRY_GROUPS, trackedMembers, untrackedMembers, groupsFor } = require(path.join(out, 'src/lib/groups/catalog.js'));
  const { groupStats, groupPairs, gapPhrase } = require(path.join(out, 'src/lib/groups/derive.js'));
  const { FULL_INDEX_CODES, economyFor } = require(path.join(out, 'src/lib/history/universe.js'));
  assert.deepEqual([...FULL_INDEX_CODES].sort(), [...facts.TRACKED_COUNTRY_CODES].sort());
  // [members, tracked]: a typo in a list changes one of the two
  const SIZE = {
    g7: [7, 7], g20: [19, 15], eu: [27, 7], 'euro-area': [21, 5], oecd: [38, 19], brics: [11, 4], nato: [32, 12],
  };
  assert.deepEqual(COUNTRY_GROUPS.map((g) => g.slug).sort(), Object.keys(SIZE).sort());
  for (const g of COUNTRY_GROUPS) {
    assert.equal(new Set(g.members).size, g.members.length, `${g.slug}: duplicate member`);
    assert.deepEqual([g.members.length, trackedMembers(g).length], SIZE[g.slug], `${g.slug}: member counts`);
    for (const c of trackedMembers(g)) assert.ok(FULL_INDEX_CODES.has(c), `${g.slug}: ${c} is not a full-index country`);
    for (const c of untrackedMembers(g)) assert.ok(economyFor(c), `${g.slug}: unknown country code ${c}`);
  }
  assert.deepEqual(groupsFor('no').map((g) => g.slug), ['oecd', 'nato']);

  const rk = (code, score) => ({ code, name: code, flag: '', region: null, score });
  const ranked = [rk('IT', 50), rk('TR', 45), rk('FR', 40), rk('US', 31)];
  const gs = groupStats(['FR', 'IT', 'DE'], ranked, new Map([['IT', { economic: 60, social: 20 }], ['FR', { economic: 40 }], ['US', { economic: 20 }]]));
  assert.deepEqual([gs.avg, gs.allAvg, gs.gap, gs.total], [45, 41.5, 3.5, 4]);
  assert.deepEqual(gs.members.map((x) => [x.code, x.rank]), [['IT', 1], ['FR', 3]]);
  assert.deepEqual(gs.domains, [{ meta: 'economic', group: 50, all: 40, gap: 10 }, { meta: 'social', group: 20, all: 20, gap: 0 }]);
  assert.equal(groupStats(['FR', 'DE'], ranked, new Map()), null); // one scored member is not an average
  assert.equal(gapPhrase(-1), '1.0 point below');
  assert.equal(groupPairs(gs.members).length, 1);
  }

  {
  // 11. Layoff totals: only structured figures, no double counting
  const { bySizeThenDate, layoffTotals, mergeReports, totalsSentence } = require(path.join(out, 'src/lib/layoffs.js'));
  const l = (company, people_affected, announcement_date) => ({ company, people_affected, announcement_date });
  const events = mergeReports([
    l('Canva', null, '2026-11-05'), l('Canva', 1300, '2026-11-04'), l('Ebay Inc', 800, '2026-11-04'), l('eBay', 800, '2026-11-01'),
    l('Ford Motor Co', 0, '2026-11-20'), l('Canva', 50, '2026-10-10'), l('Goodyear Tire & Rubber Co /oh/', null, '2026-11-21'),
  ]).sort(bySizeThenDate);
  assert.deepEqual(events.map((e) => [e.company, e.people_affected]), [
    ['Canva', 1300], ['eBay', 800], ['Canva', 50], ['Goodyear Tire & Rubber Co /oh/', null], ['Ford Motor Co', 0],
  ]);
  const t = layoffTotals(events);
  assert.deepEqual(t, { jobs: 2150, withSize: 3, withoutSize: 2, total: 5 });
  assert.equal(totalsSentence(t), '2,150 job cuts across 3 announcements in the last 30 days; 2 more without a headcount figure in our feed.');
  assert.equal(totalsSentence(layoffTotals([l('A', null, '2026-11-01'), l('B', 0, '2026-11-01')])),
    '2 layoff announcements in the last 30 days, none with a headcount figure in our feed.');
  }

  {
  // 12. Score drivers: contributions rebuild the composite; shown + rest = total
  const { contributionsByCountry, gapsVsAverage, splitDrivers, driversNote } = require(path.join(out, 'src/lib/decompose/index.js'));
  const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
  const NOW = yearsAgo(1);
  // Real registry shape: every active indicator, one country without ai_nervousness
  const META = { economic: 8, social: 7, mental: 8, technological: 2, environmental: 5 };
  const ids = [...facts.ACTIVE_INDICATOR_IDS];
  assert.equal(ids.length, Object.values(META).reduce((a, b) => a + b, 0));
  let k = 0;
  const registry = Object.entries(META).flatMap(([meta, n]) => ids.slice(k, (k += n)).map((id) => ({ id, meta_index: meta, weight_within_meta: id === 'housing_affordability' ? 0.5 : 1 })));
  const codes = ['BR', 'AU', 'NO', 'US'];
  const ms = codes.flatMap((countryCode, c) => ids
    .filter((id) => !(countryCode === 'NO' && id === 'ai_nervousness'))
    .map((indicatorId, i) => ({ countryCode, indicatorId, rawValue: 1, normalizedValue: (i * 37 + c * 53 + i * c * 11) % 101, referenceDate: i % 6 === 0 ? yearsAgo(4) : NOW, adapterId: 'worldBank' })));
  const composed = composeCountryScores(ms, registry, codes);
  const rows = composed.flatMap((x) => x.metaIndexes.map((y) => ({ country_code: x.countryCode, meta_index: y.metaIndex, value: y.value, weight: y.weight, raw_data: y.rawData })));
  const contrib = contributionsByCountry(rows);
  for (const x of composed) {
    const d = gapsVsAverage(contrib, x.countryCode);
    near(d.composite, x.compositeValue, 0.11); // composite is rounded twice (domain, total)
    near(d.gaps.reduce((a, g) => a + g.gap, 0), d.total);
    assert.ok(d.gaps.some((g) => g.indicatorId === 'ai_nervousness'));
    const s = splitDrivers(d.gaps, d.total);
    near(s.shown + s.rest, s.total);
    const listed = new Set([...s.up, ...s.down].map((g) => g.indicatorId));
    near(s.rest, d.gaps.filter((g) => !listed.has(g.indicatorId)).reduce((a, g) => a + g.gap, 0), 0.11);
    assert.equal(s.missing, x.countryCode === 'NO' ? 1 : 0);
  }
  // Technological contributes with the weight the composite uses (0.11), not the base 0.20
  const tech = composed[0].metaIndexes.find((y) => y.metaIndex === 'technological');
  near(contrib.get('BR').get('ai_nervousness') + contrib.get('BR').get('screen_time'), 0.11 * tech.value, 0.01);

  // The shown items (rounded) published for Brazil and Australia on 2026-12-23; the hidden ones are made up
  const g = (gap, missing = false) => ({ indicatorId: `i${gap}`, contribution: 0, average: 0, gap, missing });
  const br = splitDrivers([2.3, 1.8, 1.3, 1.3, 1.2, -1.4, -1.0, -0.9, -0.9, -0.8, -0.6].map((x) => g(x)), 2.3);
  assert.equal(driversNote(br), 'Shown: +2.9; the remaining indicator adds −0.6; total +2.3 points.');
  const au = splitDrivers([1.8, 1.5, 1.3, 0.7, 0.5, -1.4, -0.7, -0.7, -0.6, -0.5, -0.4, -0.4].map((x) => g(x)).concat(g(-2, true)), -0.8);
  assert.equal(driversNote(au), 'Shown: +1.9; the remaining 3 indicators net −2.7 (1 without a value, counted as 0 against the average); total −0.8 points.');
  assert.equal(driversNote(splitDrivers([g(1), g(-1)], 0)), 'Shown: all indicators; total 0.0 points.');

  // 13. Pulse score notes follow the changelog
  const { CHANGELOG, CURRENT_METHOD_VERSION, latestMethodologyChange } = require(path.join(out, 'src/lib/changelog/entries.js'));
  const { methodVersionOn, pulseScoreNote, pulseListNote, shortDateUTC } = require(path.join(out, 'src/lib/pulse/scoreNote.js'));
  assert.deepEqual(CHANGELOG.map((e) => e.date), CHANGELOG.map((e) => e.date).sort().reverse(), 'changelog must be newest first');
  assert.equal(CHANGELOG[0].version, CURRENT_METHOD_VERSION);
  assert.equal(methodVersionOn('2026-12-22T17:00:00Z'), '2.3');
  assert.equal(methodVersionOn('2026-12-23T17:00:00Z'), null); // changed that day
  const changed = latestMethodologyChange();
  const shift = (n) => new Date(Date.parse(`${changed}T12:00:00Z`) + n * 864e5).toISOString();
  const cur = { score: 35.8, computedAt: shift(0) };
  assert.equal(pulseScoreNote(shift(-1), cur),
    `Published ${shortDateUTC(shift(-1))} under methodology v${methodVersionOn(shift(-1))} (now v${CURRENT_METHOD_VERSION}); scores have since been recalculated. Composite as of ${shortDateUTC(changed)}: 35.8.`);
  assert.match(pulseScoreNote(shift(0)), /the day methodology v[\d.]+ took effect/);
  assert.doesNotMatch(pulseScoreNote(shift(-1), { score: 38.7, computedAt: shift(-1) }), /38\.7/); // not yet recalculated
  assert.equal(pulseScoreNote(shift(1), cur), null);
  assert.equal(pulseListNote([{ published_at: shift(1) }]), null);
  assert.ok(pulseListNote([{ published_at: shift(1) }, { published_at: shift(-9) }]));
  }

  {
  // 14. Layoffs: company identity, merge rules, labels
  const { bySizeThenDate, companyIdentity, formatPercent, layoffTotals, mergeReports, sourceLabel } = require(path.join(out, 'src/lib/layoffs.js'));
  const key = (n) => companyIdentity(n).key;
  for (const [a, b] of [
    ['Ebay Inc', 'eBay'], ['Pagerduty, Inc.', 'PagerDuty'], ['Family Tree Service, INc.', 'Family Tree Service, Inc.'],
    ['Federal Express Corporation - Rowland Heights', 'Federal Express Corporation'], ['Federal Express Corporation', 'FedEx Corp'],
    ['Fiscalnote Holdings, Inc. (note, Notew)', 'FiscalNote'], ['Archer Aviation Inc. (190 W. Tasman Drive)', 'Archer Aviation Inc.'],
    ['Capricor, Inc. - SD1', 'Capricor Therapeutics, Inc.'], ['Acme, L.L.C.', 'ACME Company Ltd'], ['The Gap, Inc.', 'Gap Inc.'],
    ['Acme Foods Inc dba Best Bites', 'Acme Foods'], ['Goodyear Tire & Rubber Co /oh/', 'Goodyear Tire and Rubber'],
  ]) assert.equal(key(a), key(b), `${a} != ${b}`);
  for (const [a, b] of [
    ['Vertex, Inc.', 'Vertex Pharmaceuticals Inc'], ['HV Randall Foods, LLC', 'Jobbers Meat Packing Co., (Randall Foods) LLC'],
    ['Merlin, Inc.', 'Merlin Entertainments plc'], ['Delta Air Lines', 'Delta Dental'], ['Coca-Cola Co', 'Coca Foods Co'],
    ['Alcon Research, Inc.', 'Alcon Inc'],
  ]) assert.notEqual(key(a), key(b), `${a} == ${b}`);
  assert.ok(key('Holdings Inc') && key('The Company') && key('Constructor'));

  const row = (kind) => (company, people_affected, announcement_date, extra = {}) => ({
    company, people_affected, announcement_date, is_ai_driven: false, id: `${company}${people_affected}${announcement_date}`,
    source_name: { warn: 'California EDD WARN', sec: 'SEC EDGAR (8-K Item 2.05)', news: 'Reuters' }[kind],
    source_url: kind === 'warn' ? 'https://edd.ca.gov/warn' : `https://${kind}.example/${encodeURIComponent(company)}/${announcement_date}`, ...extra,
  });
  const warn = row('warn'), sec = row('sec'), news = row('news');
  const sizes = (...rows) => mergeReports(rows).map((r) => r.people_affected);

  assert.deepEqual(sizes(warn('Acme Inc - Fresno', 50, '2026-12-01'), warn('Acme Inc - Chino', 50, '2026-12-01'), warn('Acme Inc', 20, '2026-12-01')), [120]);
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), warn('Acme', 50, '2026-12-01')), [50]); // repeat
  assert.deepEqual(sizes(warn('Acme - Chino', 50, '2026-12-01'), warn('Acme - Chino', 70, '2026-12-04')), [70]); // amended
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), warn('Acme', 70, '2026-12-16')), [70, 50]); // outside the window
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), warn('Acme - Chino', 60, '2026-12-01'), sec('Acme Inc', 400, '2026-12-03')), [400]);
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), warn('Acme - Chino', 60, '2026-12-01'), sec('Acme Inc', null, '2026-12-03')), [110]);
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), news('Acme', 900, '2026-12-02')), [900]);
  assert.deepEqual(sizes(warn('Acme', 50, '2026-12-01'), news('Acme', 30, '2026-12-02')), [50]);
  // dba joins the two names it states; two operators of one brand stay apart
  assert.equal(mergeReports([warn('Acme LLC', 10, '2026-12-01'), warn('Best Bites', 20, '2026-12-01'), warn('Acme LLC dba Best Bites', 5, '2026-12-01')]).length, 1);
  assert.equal(mergeReports([warn('Acme LLC dba Best Bites', 10, '2026-12-01'), warn('Zeta LLC dba Best Bites', 20, '2026-12-01')]).length, 2);

  // Rows on /layoffs on 2026-12-24
  const live = [
    warn('Wisk Aero LLC', 306, '2026-12-03'), warn('Archer Aviation Inc. (190 W. Tasman Drive)', 60, '2026-12-03'), sec('Archer Aviation Inc.', null, '2026-12-04', { workforce_percent: 20 }),
    warn('Federal Express Corporation - Rowland Heights', 142, '2026-11-30'), warn('Federal Express Corporation', 89, '2026-11-30'),
    warn('Capricor, Inc. - SD1', 88, '2026-12-09'), sec('Capricor Therapeutics, Inc.', null, '2026-12-14'),
    warn('Alumis Inc', 79, '2026-12-09'), sec('Alumis Inc.', null, '2026-12-09'),
    warn('HV Randall Foods, LLC', 151, '2026-11-29'), warn('Jobbers Meat Packing Co., (Randall Foods) LLC', 135, '2026-11-29'),
    warn('Family Tree Service, INc.', 96, '2026-11-30'), warn('Family Tree Service, Inc.', 63, '2026-12-15'),
    sec('Vertex, Inc.', 140, '2026-12-10'), sec('Del Monte Corp', null, '2026-12-15'),
  ];
  const merged = mergeReports(live).sort(bySizeThenDate);
  assert.deepEqual(mergeReports([...live].reverse()).sort(bySizeThenDate), merged); // input order does not matter
  assert.deepEqual(merged.map((r) => [r.company, r.people_affected, r.sources.length]), [
    ['Archer Aviation Inc.', 366, 2], ['Federal Express Corporation', 231, 1], ['HV Randall Foods, LLC', 151, 1], ['Vertex, Inc.', 140, 1],
    ['Jobbers Meat Packing Co., (Randall Foods) LLC', 135, 1], ['Family Tree Service, INc.', 96, 1], ['Capricor Therapeutics, Inc.', 88, 2],
    ['Alumis Inc.', 79, 2], ['Family Tree Service, Inc.', 63, 1], ['Del Monte Corp', null, 1],
  ]);
  assert.equal(merged[0].workforce_percent, 20);
  assert.deepEqual(layoffTotals(merged), { jobs: 1349, withSize: 9, withoutSize: 1, total: 10 });

  const label = (source_name, source_url) => sourceLabel({ source_name, source_url });
  assert.equal(label('HN Layoffs', 'https://www.rockpapershotgun.com/x'), 'rockpapershotgun.com, via Hacker News');
  assert.equal(label('HN Layoffs', 'https://news.ycombinator.com/item?id=1'), 'Hacker News');
  assert.equal(label('HN Layoffs', 'not a url'), 'Hacker News');
  assert.equal(label('California EDD WARN', 'https://edd.ca.gov/'), 'California EDD WARN');
  assert.deepEqual([7, 7.5, 43.04, 20].map(formatPercent), ['7%', '7.5%', '43%', '20%']);
  }

  {
  // 15. ECB rates: both formats give the same series; a hung API cannot sink the source
  const { ecbFxAdapter, hedged, parseEcbCsv, parseEcbHistXml } = require(path.join(out, 'src/lib/live/sources/ecbFx.js'));
  // Real rates of 18, 21 and 22 Dec 2026, read from eurofxref-hist-90d.xml (same format as eurofxref-hist.xml).
  // The markup, the CSV envelope and the 2014 day are rebuilt by hand.
  const CCY = ['USD', 'JPY', 'GBP', 'TRY', 'BRL', 'KRW'];
  const REAL = [['2026-12-22', 1.069, 172.84, 0.83609, 55.0132, 6.0686, 1431.26], ['2026-12-21', 1.0707, 173.05, 0.83743, 55.0748, 6.0768, 1427.52], ['2026-12-18', 1.0704, 172.87, 0.83648, 55.0372, 6.0752, 1439.74]];
  const xmlOf = (days) => `<?xml version="1.0" encoding="UTF-8"?>\n<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref"><gesmes:subject>Reference rates</gesmes:subject><Cube>${days.map(([d, ...v]) => `<Cube time="${d}">${v.map((x, i) => `<Cube currency="${CCY[i]}" rate="${x}"/>`).join('')}</Cube>`).join('')}</Cube></gesmes:Envelope>`;
  const csvOf = (days) => ['KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE', ...days.flatMap(([d, ...v]) => v.map((x, i) => `EXR.D.${CCY[i]}.EUR.SP00.A,D,${CCY[i]},EUR,SP00,A,${d},${x}`))].join('\r\n');
  const xml = parseEcbHistXml(xmlOf([...REAL, ['2014-12-31', 1.2, 145, 0.78, 2.8, 3.2, 1300]]), new Set(['USD', 'JPY', 'TRY']), '2015-01-01');
  assert.deepEqual([...xml.keys()], ['USD', 'JPY', 'TRY']);
  assert.deepEqual([...xml.get('USD')], REAL.map((r) => [r[0], r[1]]));
  assert.equal(xml.get('TRY').get('2026-12-22'), 55.0132);
  assert.deepEqual([...parseEcbCsv(csvOf(REAL)).get('USD')], [...xml.get('USD')]);
  assert.throws(() => parseEcbHistXml('<html>Access denied</html>', new Set(['USD']), '2015-01-01'), /no USD/);
  assert.throws(() => parseEcbCsv(''), /no USD/);

  const never = () => new Promise(() => {});
  const fail = (m) => async () => { throw new Error(m); };
  let backups = 0;
  assert.equal(await hedged(async () => 'api', async () => { backups++; return 'file'; }, 20), 'api');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(backups, 0); // no second download when the API answers
  assert.equal(await hedged(never, async () => 'file', 10), 'file');
  assert.equal(await hedged(fail('x'), async () => 'file', 60_000), 'file');
  await assert.rejects(hedged(fail('api down'), fail('file down'), 60_000), /api down \| file down/);

  // Whole adapter with a stub network: 600 synthetic business days ending on the real ones
  const days = [...REAL];
  for (let t = Date.parse('2026-12-17'), i = 0; days.length < 600; t -= 864e5) {
    if ([0, 6].includes(new Date(t).getUTCDay())) continue;
    const w = 1 + 0.05 * Math.sin(i++ / 40);
    days.push([new Date(t).toISOString().slice(0, 10), 1.07, 172 * w, 0.83 * w, 50 * w, 6 * w, 1400 * w]);
  }
  const realFetch = globalThis.fetch;
  const run = async (api) => {
    globalThis.fetch = async (u) => (String(u).includes('data-api') ? api() : new Response(xmlOf(days)));
    try { return await ecbFxAdapter.fetch({ countryCodes: ['TR', 'JP', 'US'], timeoutMs: 3_000, now: new Date('2026-12-23T08:00:00Z') }); } finally { globalThis.fetch = realFetch; }
  };
  const viaApi = await run(async () => new Response(csvOf(days)));
  const viaFile = await run(async () => new Response('busy', { status: 503 }));
  assert.equal(viaFile.health.status, 'ok');
  assert.deepEqual(viaFile.observations.map((o) => [o.countryCode, o.stressScore, o.referenceDate]), viaApi.observations.map((o) => [o.countryCode, o.stressScore, o.referenceDate]));
  assert.equal(viaFile.observations.length, 2);
  assert.match(viaFile.observations[0].payload.source, /eurofxref-hist/);
  const { SOURCE_TIMEOUT_MS } = require(path.join(out, 'src/lib/live/pipeline.js'));
  assert.ok(SOURCE_TIMEOUT_MS <= 15_000);
  }

  console.log('✓ regression checks passed');
} finally {
  rmSync(out, { recursive: true, force: true });
}
})().catch((e) => { console.error(e); process.exitCode = 1; });
