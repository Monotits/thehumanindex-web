/**
 * Currency pressure from ECB euro foreign exchange reference rates.
 *
 * ECB publishes X-per-EUR daily. We derive local-currency-per-USD
 * (X/EUR ÷ USD/EUR; EUR countries use 1 ÷ USD/EUR) and score the
 * 63-business-day (~3 months) percent change against the country's own
 * history since 2015. Positive = local currency weakening = more stress.
 *
 * Not covered: US (reserve currency — USD/USD is undefined), AR (ECB
 * stopped ARS in 2020), AE (AED is pegged to USD).
 *
 * Two ECB hosts publish the same rates: the Data Portal API, and the static
 * history file behind the reference-rates page. The API hung for over 35s in
 * Dec 2026, so the file is requested as well when the API has not answered
 * within HEDGE_MS (or fails); the first usable answer wins, inside timeoutMs.
 */

import type { LiveAdapter, LiveObservation } from '../types';
import { scoreMomentum, type Point } from '../scoring';
import { csvRecords, fetchText } from '../http';

const CURRENCY: Record<string, string> = {
  AU: 'AUD', BR: 'BRL', CA: 'CAD', FR: 'EUR', DE: 'EUR', IT: 'EUR', NL: 'EUR', ES: 'EUR',
  IN: 'INR', IL: 'ILS', JP: 'JPY', MX: 'MXN', NZ: 'NZD', NO: 'NOK', PL: 'PLN', SG: 'SGD',
  ZA: 'ZAR', KR: 'KRW', SE: 'SEK', CH: 'CHF', TR: 'TRY', GB: 'GBP',
};
const LAG = 63;
const MIN_HISTORY = 500;
const MAX_AGE_DAYS = 10;
const HEDGE_MS = 5_000;
const HIST_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml';

/** ccy → date → units per EUR */
export type EurRates = Map<string, Map<string, number>>;

function addRate(rates: EurRates, ccy: string, date: string, value: number): void {
  if (!ccy || !date || !Number.isFinite(value) || value <= 0) return;
  if (!rates.has(ccy)) rates.set(ccy, new Map());
  rates.get(ccy)!.set(date, value);
}

function requireUsd(rates: EurRates, source: string): EurRates {
  if (!rates.get('USD')?.size) throw new Error(`${source}: no USD series`);
  return rates;
}

/** Data Portal API, format=csvdata. */
export function parseEcbCsv(text: string): EurRates {
  const rates: EurRates = new Map();
  for (const r of csvRecords(text)) addRate(rates, r.CURRENCY, r.TIME_PERIOD, parseFloat(r.OBS_VALUE));
  return requireUsd(rates, 'ECB API');
}

/** eurofxref-hist.xml: one <Cube time> per day, newest first, back to 1999. Days before `since` are skipped. */
export function parseEcbHistXml(text: string, ccys: ReadonlySet<string>, since: string): EurRates {
  const rates: EurRates = new Map();
  let date = '';
  for (const m of text.matchAll(/<Cube\s+(?:time=["']([\d-]+)["']|currency=["']([A-Z]{3})["']\s+rate=["']([\d.]+)["'])/g)) {
    if (m[1]) {
      date = m[1];
      if (date < since) break;
    } else if (ccys.has(m[2])) addRate(rates, m[2], date, parseFloat(m[3]));
  }
  return requireUsd(rates, 'ECB file');
}

/**
 * Run `primary`; start `backup` once it fails or after `hedgeMs`. First success
 * wins; rejects with both messages when neither works.
 */
export function hedged<T>(primary: () => Promise<T>, backup: () => Promise<T>, hedgeMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const errors: string[] = [];
    let started = false;
    const failed = (e: unknown) => {
      errors.push((e as Error).message);
      if (errors.length === 2) reject(new Error(errors.join(' | ')));
    };
    const startBackup = () => {
      if (started) return;
      started = true;
      backup().then(resolve, failed);
    };
    const timer = setTimeout(startBackup, hedgeMs);
    primary().then(
      v => { clearTimeout(timer); resolve(v); },
      e => { clearTimeout(timer); failed(e); startBackup(); },
    );
  });
}

export const ecbFxAdapter: LiveAdapter = {
  id: 'ecbFx',
  signals: ['fx_pressure'],

  async fetch({ countryCodes, timeoutMs, now }) {
    const started = Date.now();
    const wanted = countryCodes.filter(c => CURRENCY[c]);
    const ccys = Array.from(new Set(wanted.map(c => CURRENCY[c]).filter(c => c !== 'EUR')));
    const startYear = (now ?? new Date()).getUTCFullYear() - 11;
    const since = `${startYear}-01-01`;
    const needed = new Set(['USD', ...ccys]);
    const url = `https://data-api.ecb.europa.eu/service/data/EXR/D.${[...needed].join('+')}.EUR.SP00.A?startPeriod=${since}&format=csvdata&detail=dataonly`;

    try {
      const { rates: perEur, source } = await hedged(
        async () => ({ rates: parseEcbCsv(await fetchText(url, timeoutMs, 'text/csv')), source: 'data-api.ecb.europa.eu' }),
        async () => ({
          rates: parseEcbHistXml(await fetchText(HIST_URL, Math.max(1_000, timeoutMs - (Date.now() - started)), 'application/xml'), needed, since),
          source: 'www.ecb.europa.eu/eurofxref-hist',
        }),
        HEDGE_MS,
      );
      const usd = perEur.get('USD')!;

      const seriesFor = (ccy: string): Point[] => {
        const pts: Point[] = [];
        for (const [date, usdPerEur] of usd) {
          if (ccy === 'EUR') pts.push({ date, value: 1 / usdPerEur });
          else {
            const x = perEur.get(ccy)?.get(date);
            if (x !== undefined) pts.push({ date, value: x / usdPerEur });
          }
        }
        return pts.sort((a, b) => (a.date < b.date ? -1 : 1));
      };

      const cache = new Map<string, Point[]>();
      const observations: LiveObservation[] = [];
      for (const cc of wanted) {
        const ccy = CURRENCY[cc];
        if (!cache.has(ccy)) cache.set(ccy, seriesFor(ccy));
        const series = cache.get(ccy)!;
        const s = scoreMomentum(series, { lag: LAG, kind: 'pct', minHistory: MIN_HISTORY, maxAgeDays: MAX_AGE_DAYS, now });
        if (!s) continue;
        observations.push({
          countryCode: cc, signalId: 'fx_pressure', rawValue: s.rawValue, stressScore: s.stressScore,
          referenceDate: s.referenceDate, historyN: s.historyN, adapterId: this.id,
          payload: { source, currency: ccy, z: s.zScore, sigma: s.sigma, local_per_usd: series[series.length - 1].value, lag_business_days: LAG },
        });
      }
      return {
        observations,
        health: { adapter: this.id, status: observations.length ? 'ok' : 'degraded', observations: observations.length, durationMs: Date.now() - started, error: null },
      };
    } catch (e) {
      return {
        observations: [],
        health: { adapter: this.id, status: 'failed', observations: 0, durationMs: Date.now() - started, error: (e as Error).message },
      };
    }
  },
};
