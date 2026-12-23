/** Open Graph image for structural-only countries. Says "structural index" on the card itself. */

import { ImageResponse } from 'next/og';
import { loadStructuralCountry } from '@/lib/history/structural';
import { signed } from '@/lib/history/profile';
import { flagFor } from '@/lib/history/universe';
import { loadGoogleFont } from './font';

export async function renderStructuralCard(code: string): Promise<Response> {
  const c = await loadStructuralCountry(code);
  if (!c) return new Response('Not found', { status: 404 });
  const { economy, year, history, horizons } = c;
  const main = horizons[0];
  const level = (y: number) => history.find(h => h.year === y)!.composite!.toFixed(1);
  const [black, bold] = await Promise.all([loadGoogleFont('Inter', 900), loadGoogleFont('Inter', 600)]);
  const fonts = [
    ...(black ? [{ name: 'Inter', data: black, weight: 900 as const, style: 'normal' as const }] : []),
    ...(bold ? [{ name: 'Inter', data: bold, weight: 600 as const, style: 'normal' as const }] : []),
  ];
  const muted = '#A5A29B';
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0B0B0D', color: '#F5F3EE', padding: '52px 64px', fontFamily: 'Inter', fontWeight: 600 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: muted, letterSpacing: 3 }}>
          <div style={{ display: 'flex' }}>THE HUMAN INDEX</div>
          <div style={{ display: 'flex' }}>{`STRUCTURAL INDEX · ${year}`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <div style={{ display: 'flex', fontSize: 64 }}>{flagFor(economy.iso2)}</div>
            <div style={{ display: 'flex', fontSize: economy.name.length > 20 ? 48 : 68, fontWeight: 900, letterSpacing: -2 }}>{economy.name}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28, marginTop: 14 }}>
            <div style={{ display: 'flex', fontSize: 200, fontWeight: 900, letterSpacing: -8, lineHeight: 1 }}>{main ? signed(main.change) : level(year)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', paddingBottom: 28 }}>
              <div style={{ display: 'flex', fontSize: 40, fontWeight: 900 }}>{main ? `points since ${main.from}` : `level in ${year}`}</div>
              <div style={{ display: 'flex', fontSize: 28, color: muted }}>{main ? `${level(main.from)} in ${main.from}, ${level(year)} in ${year}` : 'First scored year'}</div>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: muted }}>
          <div style={{ display: 'flex' }}>World Bank data only. Levels are not comparable between countries.</div>
          <div style={{ display: 'flex' }}>thehumanindex.org</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: fonts.length ? fonts : undefined, headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
  );
}
