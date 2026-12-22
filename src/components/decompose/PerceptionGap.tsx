import Link from 'next/link';
import { perceptionReading, type PerceptionGap as Gap } from '@/lib/decompose/perception';

/** Country page: economic hard data vs survey answers, each against the tracked-country average. */
export function PerceptionGap({ countryName, data, names }: { countryName: string; data: Gap; names: Record<string, string> }) {
  const rows = [
    { label: 'Objective stress', detail: 'Economic domain: official statistics and compiled estimates', v: data.objective, avg: data.avgObjective },
    { label: 'Felt stress', detail: 'Survey answers, equally weighted', v: data.felt, avg: data.avgFelt },
  ];
  return (
    <section id="perception" className="scroll-mt-24">
      <div className="mb-6 max-w-2xl">
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold mb-2">Objective vs felt stress</h2>
        <p className="text-foreground-muted text-pretty">{perceptionReading(countryName, data)}</p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full max-w-3xl text-sm border-collapse">
          <thead>
            <tr className="border-b border-border-strong text-xs uppercase tracking-wider text-foreground-muted">
              <th scope="col" className="text-left py-3 pr-3 font-medium">Measure (0–100)</th>
              <th scope="col" className="text-right py-3 pr-3 font-medium">{countryName}</th>
              <th scope="col" className="text-right py-3 pr-3 font-medium">Average</th>
              <th scope="col" className="text-right py-3 font-medium">Difference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.label} className="border-b border-border">
                <th scope="row" className="text-left py-3 pr-3 font-medium">
                  {r.label}
                  <div className="text-xs font-normal text-foreground-subtle">{r.detail}</div>
                </th>
                <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold">{r.v.toFixed(1)}</td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums text-foreground-muted">{r.avg.toFixed(1)}</td>
                <td className="py-3 text-right font-mono tabular-nums">{r.v >= r.avg ? '+' : '−'}{Math.abs(r.v - r.avg).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-foreground-subtle max-w-3xl text-pretty">
        Felt stress averages the stress scores of{' '}
        {data.used.map((id, i) => (
          <span key={id}>{i > 0 && ', '}<Link href={`/indicator/${id}`} className="underline decoration-foreground-subtle/40 underline-offset-2 hover:text-foreground">{names[id] ?? id}</Link></span>
        ))}. Averages cover the {data.countries} countries with enough survey data. The two scales use different bounds, so compare the
        differences, not the levels. This is a reading of existing indicators and does not enter the composite; sources are listed per indicator below.
      </p>
    </section>
  );
}
