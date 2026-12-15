import { CALC_TEXT } from '../content/calcText';
import { explain } from '../engine/explain';
import { CLASS_BANDS } from '../engine/classify';
import { CRITERIA } from '../engine/criteria';
import { formatBand, formatPoints } from '../engine/format';
import type { Direction, Strength } from '../engine/types';
import { BAND_COLOUR, PointsBar } from '../components/PointsBar';
import { useCaseStore } from '../store/caseStore';

const STRENGTHS: Strength[] = ['very strong', 'strong', 'moderate', 'supporting'];
const SIDES: { dir: Direction; title: string; on: string }[] = [
  { dir: 'oncogenic', title: 'Oncogenic evidence', on: 'border-rose-700 bg-rose-50 ring-2 ring-rose-700' },
  { dir: 'benign', title: 'Benign evidence', on: 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700' },
];

export function CalculatorPage() {
  const selected = useCaseStore((s) => s.calcSelected);
  const toggle = useCaseStore((s) => s.toggleCriterion);
  const setSelected = useCaseStore((s) => s.setCalcSelected);
  const { result: r, steps } = explain(selected);
  const excludedBy = new Map(r.excluded.map((x) => [x.code, x]));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="order-2 space-y-6 lg:order-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-2xl font-semibold">Score calculator</h2>
          <button
            type="button"
            onClick={() => setSelected([])}
            disabled={selected.length === 0}
            className="rounded border border-slate-400 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-40"
          >
            Clear all
          </button>
        </div>
        <p className="text-slate-700">
          Click every criterion the evidence supports. Overlapping criteria are handled by the SOP rules: they stay selected but
          are not counted, and the reason is shown.
        </p>
        {SIDES.map((side) => (
          <section key={side.dir} aria-labelledby={`side-${side.dir}`} className="space-y-3">
            <h3 id={`side-${side.dir}`} className="text-lg font-semibold">
              {side.title}
            </h3>
            {STRENGTHS.map((st) => {
              const list = CRITERIA.filter((c) => c.direction === side.dir && c.strength === st);
              if (list.length === 0) return null;
              return (
                <div key={st}>
                  <h4 className="mb-1 text-sm font-semibold text-slate-700">
                    {st[0]!.toUpperCase() + st.slice(1)} ({formatPoints(list[0]!.points)} each)
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {list.map((c) => {
                      const on = selected.includes(c.code);
                      const ex = excludedBy.get(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(c.code)}
                          className={`flex min-h-11 flex-col items-start rounded-lg border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                            on ? side.on : 'border-slate-300 bg-white hover:border-slate-500'
                          }`}
                        >
                          <span className="flex w-full items-center justify-between gap-2">
                            <span className="font-mono font-semibold">
                              <span aria-hidden="true">{on ? '☑' : '☐'} </span>
                              {c.code}
                            </span>
                            <span className={`tabular-nums font-semibold ${ex ? 'text-slate-400 line-through' : ''}`}>{formatPoints(c.points)}</span>
                          </span>
                          <span className="text-sm text-slate-800">{c.text}</span>
                          {on && ex && (
                            <span className="mt-1 text-xs font-medium text-amber-900">
                              Not counted: {ex.rule.ruleText} ({ex.rule.source})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>

      <aside aria-label="Calculated score" className="order-1 lg:order-2">
        <div className="space-y-3 rounded-lg border border-slate-300 bg-white p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <p aria-live="polite">
            <span className="text-4xl font-bold tabular-nums">{formatPoints(r.total)}</span>
            <span className="sr-only"> points, </span>
            <span className={`mt-1 block rounded px-2 py-1 text-lg font-semibold ${BAND_COLOUR[r.band.className]}`}>{r.band.label}</span>
          </p>
          <PointsBar total={r.total} />
          <section aria-labelledby="how-h" className="border-t border-slate-300 pt-3">
            <h3 id="how-h" className="font-semibold">
              How this score was calculated
            </h3>
            <ol className="mt-2 space-y-3">
              {steps.map((st, i) => (
                <li key={st.title}>
                  <p className="text-sm font-semibold">
                    {i + 1}. {st.title}
                  </p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {st.lines.map((l) => (
                      <li
                        key={l.text}
                        className={
                          l.tone === 'excluded'
                            ? 'rounded bg-amber-50 px-2 py-1 text-amber-950'
                            : l.tone === 'warning'
                              ? 'rounded bg-amber-100 px-2 py-1 font-medium text-amber-950'
                              : l.tone === 'counted'
                                ? 'text-slate-900'
                                : 'text-slate-800'
                        }
                        role={l.tone === 'warning' ? 'alert' : undefined}
                      >
                        {l.tone === 'counted' && <span aria-hidden="true">✓ </span>}
                        {l.tone === 'excluded' && <span aria-hidden="true">✗ </span>}
                        {l.text}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">The method in general</summary>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              {CALC_TEXT.method.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ol>
          </details>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Class bands</summary>
            <ul className="mt-1">
              {CLASS_BANDS.map((b) => (
                <li key={b.className} className="flex justify-between">
                  <span>{b.label}</span>
                  <span className="tabular-nums">{formatBand(b)}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </aside>
    </div>
  );
}
