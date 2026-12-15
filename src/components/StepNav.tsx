import { STEPS } from '../content/steps';
import type { EvaluationResult } from '../engine/types';

export function StepNav({ current, onSelect, result }: { current: number; onSelect: (i: number) => void; result: EvaluationResult }) {
  const pctDone = ((current + 1) / STEPS.length) * 100;
  return (
    <nav aria-label="SOP steps">
      <div className="h-2 overflow-hidden rounded bg-slate-200" aria-hidden="true">
        <div className="h-full bg-blue-700 transition-all" style={{ width: `${pctDone}%` }} />
      </div>
      <p className="sr-only">
        Step {current + 1} of {STEPS.length}
      </p>
      <ol className="mt-2 flex flex-wrap gap-1">
        {STEPS.map((s, i) => {
          const appliedHere = s.id === '6.9' ? 0 : result.applied.filter((a) => s.criteria.includes(a.code)).length;
          const active = i === current;
          return (
            <li key={s.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={active ? 'step' : undefined}
                className={`rounded px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 ${
                  active ? 'bg-blue-700 font-semibold text-white' : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                <span className="font-mono">{s.id}</span>
                <span className="ml-1 hidden xl:inline">{s.title}</span>
                {appliedHere > 0 && (
                  <span className={`ml-1 rounded-full px-1.5 text-xs ${active ? 'bg-white text-blue-800' : 'bg-green-100 text-green-900'}`}>
                    {appliedHere}
                    <span className="sr-only"> criteria applied</span>
                  </span>
                )}
                <span className="sr-only xl:hidden">: {s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
