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
  'src/lib/groups/catalog.ts',
  'src/lib/groups/derive.ts',
  'src/lib/layoffs.ts',
];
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
  // 9. Structural index: universe, coverage gate, composition, ranking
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

  const { buildSnapshot, contiguousTail, median } = lib('snapshot');
  const sr = (country_code, year, composite) => ({ country_code, year, composite, meta: cov(6, 3, 4, 3) });
  assert.equal(buildSnapshot([sr('US', 2025, 30), sr('TR', 2025, 40)]), null); // structural backfill not run → nothing published
  const snap = buildSnapshot([sr('US', 2026, 31), sr('US', 2025, 30), sr('KE', 2025, 40), sr('GH', 2025, 40), sr('UG', 2025, 35), sr('XX', 2025, 90)]);
  assert.equal(snap.year, 2025);  // last year BOTH groups have
  assert.deepEqual(snap.rows.map((r) => [r.iso2, r.rank]), [['GH', 1], ['KE', 1], ['UG', 3], ['US', 4]]);
  assert.equal(snap.count, 4);
  assert.equal(median([3, 1, 2, 10]), 2.5);
  assert.deepEqual(contiguousTail([{ year: 2021, composite: 1 }, { year: 2023, composite: 1 }, { year: 2024, composite: 1 }], 2024).map((p) => p.year), [2023, 2024]);
  assert.equal(economyFor('ke').iso3, 'KEN');
  }

  {
  // 10. Country groups: membership sanity and averages
  const { COUNTRY_GROUPS, trackedMembers, untrackedMembers, groupsFor } = require(path.join(out, 'src/lib/groups/catalog.js'));
  const { groupStats, groupPairs, gapPhrase } = require(path.join(out, 'src/lib/groups/derive.js'));
  const { FULL_INDEX_CODES, economyFor } = require(path.join(out, 'src/lib/history/universe.js'));
  assert.deepEqual([...FULL_INDEX_CODES].sort(), [...facts.TRACKED_COUNTRY_CODES].sort());
  // [members, tracked]: a typo in a list changes one of the two
  const SIZE = {
    g7: [7, 7], g20: [19, 15], eu: [27, 7], 'euro-area': [21, 5], oecd: [38, 19], brics: [11, 4], nordics: [5, 2], nato: [32, 12], commonwealth: [56, 7],
  };
  assert.deepEqual(COUNTRY_GROUPS.map((g) => g.slug).sort(), Object.keys(SIZE).sort());
  for (const g of COUNTRY_GROUPS) {
    assert.equal(new Set(g.members).size, g.members.length, `${g.slug}: duplicate member`);
    assert.deepEqual([g.members.length, trackedMembers(g).length], SIZE[g.slug], `${g.slug}: member counts`);
    for (const c of trackedMembers(g)) assert.ok(FULL_INDEX_CODES.has(c), `${g.slug}: ${c} is not a full-index country`);
    for (const c of untrackedMembers(g)) assert.ok(economyFor(c), `${g.slug}: unknown country code ${c}`);
  }
  assert.deepEqual(groupsFor('no').map((g) => g.slug), ['oecd', 'nordics', 'nato']);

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
    ['Canva', 1300], ['Ebay Inc', 800], ['Canva', 50], ['Goodyear Tire & Rubber Co /oh/', null], ['Ford Motor Co', 0],
  ]);
  const t = layoffTotals(events);
  assert.deepEqual(t, { jobs: 2150, withSize: 3, withoutSize: 2, total: 5 });
  assert.equal(totalsSentence(t), '2,150 job cuts across 3 announcements in the last 30 days; 2 more without a headcount figure in our feed.');
  assert.equal(totalsSentence(layoffTotals([l('A', null, '2026-11-01'), l('B', 0, '2026-11-01')])),
    '2 layoff announcements in the last 30 days, none with a headcount figure in our feed.');
  }

  console.log('✓ regression checks passed');
} finally {
  rmSync(out, { recursive: true, force: true });
}
