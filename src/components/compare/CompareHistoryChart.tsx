'use client';

import { useState } from 'react';
import { SERIES } from './series';

export interface ComparePoint { year: number; a: number | null; b: number | null }

const signed = (v: number, digits: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}`;

/** Change of each country's historical index since the first shared year (both lines start at 0). */
export function CompareHistoryChart({ data, nameA, nameB }: { data: ComparePoint[]; nameA: string; nameB: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = data.flatMap(d => [d.a, d.b]).filter((v): v is number => v !== null);
  if (data.length < 2 || vals.length < 2) return null;

  const width = 800, height = 280, padL = 36, padR = 16, padT = 14, padB = 24;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const step = Math.max(...vals) - Math.min(...vals) > 30 ? 10 : 5; // multiples of the step, so 0 is always a gridline
  const yMin = Math.floor((Math.min(...vals) - 2) / step) * step;
  const yMax = Math.ceil((Math.max(...vals) + 2) / step) * step;
  const x = (i: number) => padL + (i * innerW) / (data.length - 1);
  const y = (v: number) => padT + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  const path = (k: 'a' | 'b') => {
    let pen = false;
    return data.map((d, i) => {
      const v = d[k];
      if (v === null) { pen = false; return ''; }
      const cmd = `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
      return cmd;
    }).join(' ');
  };
  const yTicks = Array.from({ length: Math.floor((yMax - yMin) / step) + 1 }, (_, i) => yMin + i * step);
  const last = data.length - 1;
  const xTicks = data.map((d, i) => ({ d, i })).filter(({ d, i }) => i === 0 || i === last || (d.year % 5 === 0 && last - i > 1));
  const h = hover !== null ? data[hover] : null;
  const series = [{ k: 'a' as const, name: nameA, c: SERIES[0] }, { k: 'b' as const, name: nameB, c: SERIES[1] }];

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-5 text-sm">
        {series.map(s => (
          <li key={s.k} className="inline-flex items-center gap-2">
            <span className={`inline-block h-0.5 w-5 ${s.c.bg}`} aria-hidden="true" />{s.name}
          </li>
        ))}
      </ul>
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={`Change in the historical structural index of ${nameA} and ${nameB}, in points, ${data[0].year}–${data[last].year}; values in the table below`}
          onMouseMove={e => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round((((e.clientX - r.left) / r.width) * width - padL) / innerW * last);
            setHover(i >= 0 && i <= last ? i : null);
          }}
          onMouseLeave={() => setHover(null)}
        >
          {yTicks.map(v => (
            <g key={v}>
              <line x1={padL} x2={padL + innerW} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--foreground-subtle)' : 'var(--border)'} strokeWidth="0.5" />
              <text x={padL - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fontFamily="var(--font-plex-mono), monospace" fill="var(--foreground-subtle)">{signed(v, 0)}</text>
            </g>
          ))}
          {xTicks.map(({ d, i }) => (
            <text key={d.year} x={x(i)} y={padT + innerH + 16} textAnchor="middle" fontSize="10" fontFamily="var(--font-plex-mono), monospace" fill="var(--foreground-subtle)">{d.year}</text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + innerH} stroke="var(--foreground-subtle)" strokeWidth="0.5" strokeDasharray="2 3" />}
          {series.map(s => (
            <path key={s.k} d={path(s.k)} fill="none" className={s.c.stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {hover !== null && h && series.map(s => h[s.k] !== null && (
            <circle key={s.k} cx={x(hover)} cy={y(h[s.k]!)} r="4" className={s.c.fill} stroke="var(--background)" strokeWidth="2" />
          ))}
        </svg>
        {h && (
          <div
            className="pointer-events-none absolute top-2 rounded-md border border-border bg-background px-3 py-2 text-xs shadow-sm"
            style={{ left: `${Math.min(75, Math.max(2, (x(hover!) / width) * 100))}%` }}
          >
            <div className="font-medium">{h.year}</div>
            {series.map(s => (
              <div key={s.k} className="flex items-center gap-2 text-foreground-muted">
                <span className={`inline-block h-2 w-2 rounded-full ${s.c.bg}`} aria-hidden="true" />
                {s.name} <span className="font-mono tabular-nums text-foreground">{h[s.k] === null ? '—' : signed(h[s.k]!, 1)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
