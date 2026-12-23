/**
 * Compute the structural index for the whole World Bank universe WITHOUT a
 * database, straight from api.worldbank.org, using the same code as the cron.
 *
 *   node scripts/structural-offline.cjs            coverage report (no ranking: levels are not comparable between countries)
 *   node scripts/structural-offline.cjs KE NG VN   also print every input of these countries, for checking by hand
 *
 * Bounds below mirror the `indicators` table after migration 036. Compare a
 * full-index country with /api/historical/{iso2} to confirm they still match.
 */
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const R = (id, meta_index, normalize_low, normalize_high, normalize_invert = false) =>
  ({ id, meta_index, normalize_low, normalize_high, normalize_invert, weight_within_meta: 1, active: true });
const REGISTRY = [
  R('unemployment_rate', 'economic', 2, 20), R('youth_unemployment_rate', 'economic', 5, 45), R('gini_index', 'economic', 25, 55),
  R('inflation_rate', 'economic', 2, 80), R('gdp_growth_rate', 'economic', 4, -3, true), R('age_dependency_ratio', 'economic', 40, 80),
  R('fertility_rate', 'social', 2.1, 1.0, true), R('adolescent_fertility_rate', 'social', 5, 80), R('homicide_rate', 'social', 1, 40),
  R('suicide_rate', 'mental', 5, 30), R('life_expectancy', 'mental', 82, 60, true), R('mortality_rate_under5', 'mental', 2, 60), R('alcohol_consumption_per_capita', 'mental', 3, 15),
  R('air_pollution', 'environmental', 5, 60), R('co2_per_capita', 'environmental', 2, 20), R('renewable_energy_pct', 'environmental', 60, 5, true),
];

(async () => {
  const root = path.resolve(__dirname, '..');
  const out = mkdtempSync(path.join(tmpdir(), 'thi-hsi-'));
  try {
    try {
      execFileSync(path.join(root, 'node_modules/.bin/tsc'),
        ['src/lib/history/snapshot.ts', 'src/lib/history/structuralPipeline.ts', '--outDir', out, '--rootDir', 'src', '--module', 'commonjs',
          '--target', 'es2020', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule', '--noEmitOnError', 'false'], { cwd: root, stdio: 'pipe' });
    } catch { /* path-alias type noise; JS is still emitted */ }
    const lib = f => require(path.join(out, `lib/history/${f}.js`));
    const { fetchSeriesAllEconomies, composeStructural } = lib('structuralPipeline');
    const { ECONOMIES } = lib('universe');
    const { buildSnapshot } = lib('snapshot');
    const endYear = new Date().getUTCFullYear() - 1;

    const obs = [];
    for (const ind of REGISTRY) {
      const rows = await fetchSeriesAllEconomies(ind, ECONOMIES, 1995, endYear);
      console.log(`${ind.id.padEnd(32)} ${String(new Set(rows.map(r => r.countryCode)).size).padStart(3)} economies  ${rows.length} values`);
      obs.push(...rows);
    }
    const scores = composeStructural(obs, REGISTRY, ECONOMIES.map(e => e.iso2), endYear);
    const last = scores.filter(s => s.year === endYear);
    const snap = buildSnapshot(last.map(s => ({ country_code: s.countryCode, year: s.year, composite: s.composite, meta: s.meta })));
    const at = (cc, y) => scores.find(s => s.countryCode === cc && s.year === y);
    console.log(`\n${endYear}: ${last.filter(s => s.composite !== null).length} of ${ECONOMIES.length} economies pass the coverage threshold`);
    console.log('Below threshold: ' + last.filter(s => s.composite === null).map(s => `${s.countryCode}(${s.indicatorsUsed})`).join(' '));
    console.log('\nAlphabetical. First scored year -> latest, inputs used');
    for (const r of snap.rows) {
      const first = scores.find(s => s.countryCode === r.iso2 && s.composite !== null), l = at(r.iso2, endYear);
      console.log(`${r.iso2} ${r.name.padEnd(34)} ${first.year}: ${first.composite.toFixed(1).padStart(5)}  ${endYear}: ${l.composite.toFixed(1).padStart(5)}  ${l.indicatorsUsed}/16 ${r.full ? 'full' : ''}`);
    }

    for (const cc of process.argv.slice(2).map(a => a.toUpperCase())) {
      console.log(`\n${cc} ${JSON.stringify(last.find(s => s.countryCode === cc)?.meta)}`);
      for (const ind of REGISTRY) {
        const o = obs.filter(x => x.countryCode === cc && x.indicatorId === ind.id).sort((a, b) => b.year - a.year)[0];
        console.log(`  ${ind.meta_index.padEnd(13)} ${ind.id.padEnd(32)} ${o ? `${o.rawValue} (${o.year}) -> ${o.normalizedValue}` : 'no data'}`);
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
})().catch(e => { console.error(e.message, e.cause?.message ?? ''); process.exit(1); });
