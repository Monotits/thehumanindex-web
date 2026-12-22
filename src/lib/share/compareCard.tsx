/** Open Graph image (1200×630) for /compare/{pair}: two scores, one gap line. */

import { ImageResponse } from 'next/og';
import { bandFor } from '@/lib/ui/tokens';
import { loadPair } from '@/lib/compare/load';
import { verdictFor } from '@/lib/compare/derive';
import { parsePair } from '@/lib/compare/pairs';
import { C, cardFonts, monthLabel, notFound } from './kit';

export async function renderCompareCard(raw: string): Promise<Response> {
  const pair = parsePair(raw);
  if (!pair) return notFound();
  const [data, fonts] = await Promise.all([loadPair(pair.a, pair.b), cardFonts()]);
  if (!data) return new Response('Unavailable', { status: 503 });
  if (data === 'unknown') return notFound();
  const v = verdictFor(data.a, data.b);
  const line = !v ? 'Side by side' : v.higher ? `${v.higher.name} is under more stress: +${v.gap.toFixed(1)}` : 'Level on the composite';

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: C.bg, color: C.fg, padding: '48px 60px', fontFamily: 'Inter' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, color: C.muted, letterSpacing: 3, fontWeight: 600 }}>
          <div style={{ display: 'flex' }}>THE HUMAN INDEX</div>
          <div style={{ display: 'flex' }}>{`STRESS SCORE, 0–100 · ${monthLabel()}`}</div>
        </div>
        <div style={{ display: 'flex', flex: 1, gap: 32, marginTop: 36, marginBottom: 32 }}>
          {[data.a, data.b].map(c => {
            const band = bandFor(c.composite);
            const color = v?.higher?.code === c.code ? C.hot : C.fg;
            return (
              <div key={c.code} style={{ display: 'flex', flexDirection: 'column', flex: 1, background: C.panel, borderRadius: 24, padding: '32px 36px', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ display: 'flex', fontSize: 48 }}>{c.flag}</div>
                  <div style={{ display: 'flex', fontSize: c.name.length > 12 ? 36 : 48, fontWeight: 900, letterSpacing: -1 }}>{c.name}</div>
                </div>
                <div style={{ display: 'flex', fontSize: 160, fontWeight: 900, letterSpacing: -6, lineHeight: 1, color }}>{c.composite?.toFixed(1) ?? '—'}</div>
                <div style={{ display: 'flex', fontSize: 24, color: C.muted, fontWeight: 600 }}>
                  {c.rank && band ? `#${c.rank} of ${data.overview.ranked.length} · ${band}` : 'No composite'}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 900 }}>{line}</div>
          <div style={{ display: 'flex', fontSize: 26, color: C.muted, fontWeight: 900 }}>thehumanindex.org</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts, headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
  );
}
