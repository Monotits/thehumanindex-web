/**
 * World Bank economy list used by the structural index
 * (src/lib/history/wb-economies.json).
 *
 *   node scripts/wb-economies.mjs --check   validate the committed file (offline)
 *   node scripts/wb-economies.mjs --fetch   refresh regions / income groups from the World Bank API, print the diff, rewrite the file
 *   node scripts/wb-economies.mjs --sql     print the countries INSERT used by the migration
 *
 * The committed file was written from the FY2027 classification (July 2026).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../src/lib/history/wb-economies.json', import.meta.url);
const REGION = { EAS: 'east-asia-pacific', ECS: 'europe-central-asia', LCN: 'latin-america-caribbean', MEA: 'mena-ap', NAC: 'north-america', SAS: 'south-asia', SSF: 'sub-saharan-africa' };
const INCOME = { LIC: 'low', LMC: 'lower-middle', UMC: 'upper-middle', HIC: 'high' };
const LABEL = { 'east-asia-pacific': 'East Asia & Pacific', 'europe-central-asia': 'Europe & Central Asia', 'latin-america-caribbean': 'Latin America & Caribbean', 'mena-ap': 'Middle East, North Africa, Afghanistan & Pakistan', 'north-america': 'North America', 'south-asia': 'South Asia', 'sub-saharan-africa': 'Sub-Saharan Africa' };
const rows = JSON.parse(readFileSync(FILE, 'utf8'));
const mode = process.argv[2];

function check(list) {
  const problems = [];
  for (const k of ['iso2', 'iso3', 'name']) {
    const seen = new Set();
    for (const r of list) { if (seen.has(r[k])) problems.push(`duplicate ${k}: ${r[k]}`); seen.add(r[k]); }
  }
  for (const r of list) {
    if (!/^[A-Z]{2}$/.test(r.iso2) || !/^[A-Z]{3}$/.test(r.iso3)) problems.push(`bad code: ${JSON.stringify(r)}`);
    if (!Object.values(REGION).includes(r.region)) problems.push(`bad region: ${JSON.stringify(r)}`);
    if (!Object.values(INCOME).includes(r.income)) problems.push(`bad income: ${JSON.stringify(r)}`);
  }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(`ok: ${list.length} economies`);
}

if (mode === '--check') {
  check(rows);
} else if (mode === '--fetch') {
  const res = await fetch('https://api.worldbank.org/v2/country?format=json&per_page=400');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const live = (await res.json())[1].filter(c => c.region.id !== 'NA'); // NA = aggregates
  const byIso3 = new Map(rows.map(r => [r.iso3, r]));
  const next = live.map(c => {
    const old = byIso3.get(c.id);
    const r = {
      iso2: old?.iso2 ?? c.iso2Code, iso3: c.id, name: old?.name ?? c.name,
      region: REGION[c.region.id] ?? old?.region,
      income: INCOME[c.incomeLevel.id] ?? old?.income, // temporarily unclassified economies keep their last group
    };
    if (!old) console.log(`+ ${JSON.stringify(r)}`);
    else if (old.region !== r.region || old.income !== r.income) console.log(`~ ${r.iso3}: ${old.region}/${old.income} -> ${r.region}/${r.income}`);
    return r;
  });
  for (const r of rows) if (!live.some(c => c.id === r.iso3)) console.log(`- ${r.iso3} ${r.name}`);
  next.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  check(next);
  writeFileSync(FILE, '[\n' + next.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
} else if (mode === '--sql') {
  const q = s => `'${s.replace(/'/g, "''")}'`;
  const flag = c => String.fromCodePoint(...[...c].map(x => 0x1f1e6 + x.charCodeAt(0) - 65));
  // The full-index countries already have rows (migration 007) — never re-list them here.
  const adapter = readFileSync(new URL('../src/lib/indicators/sources/worldBank.ts', import.meta.url), 'utf8');
  const full = new Set([...adapter.match(/WB_ISO2_TO_ISO3[^{]*\{([\s\S]*?)\};/)[1].matchAll(/([A-Z]{2}): '/g)].map(m => m[1]));
  const structural = rows.filter(r => !full.has(r.iso2));
  console.log('INSERT INTO countries (code, name, region, flag_emoji, active) VALUES');
  console.log(structural.map(r => `  (${q(r.iso2)}, ${q(r.name)}, ${q(LABEL[r.region])}, '${flag(r.iso2)}', false)`).join(',\n'));
  console.log('ON CONFLICT (code) DO NOTHING;');
} else {
  console.error('usage: node scripts/wb-economies.mjs --check | --fetch | --sql');
  process.exit(1);
}
