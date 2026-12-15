import type { SopStep } from '../engine/types';
import { useCaseStore } from '../store/caseStore';

const linkCls = 'text-blue-800 underline hover:text-blue-950';
const btn = 'rounded px-3 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';

/** Data found by the online lookup for one step: suggestions to accept, plus notes. */
export function StepFindings({ step }: { step: SopStep }) {
  const lookup = useCaseStore((s) => s.lookup);
  const accept = useCaseStore((s) => s.acceptSuggestion);
  const dismiss = useCaseStore((s) => s.dismissSuggestion);
  const suggestions = lookup.suggestions.filter((s) => s.step === step);
  const notes = lookup.notes.filter((n) => n.step === step);
  if (lookup.status !== 'done' || (suggestions.length === 0 && notes.length === 0)) return null;

  return (
    <section className="rounded-lg border-l-4 border-violet-700 bg-violet-50 p-4" aria-label="Found online">
      <h3 className="font-semibold text-violet-950">Found online ({lookup.fetchedOn})</h3>
      <p className="text-sm text-slate-800">Check each value on the source page before you accept it.</p>
      {suggestions.length > 0 && (
        <ul className="mt-2 space-y-2">
          {suggestions.map((s) => (
            <li key={s.id} className="rounded border border-violet-200 bg-white p-3">
              <p className="text-sm">
                <span className="font-medium">{s.field}:</span> <span className="font-mono">{s.value}</span>
              </p>
              {s.detail && <p className="text-sm text-slate-700">{s.detail}</p>}
              <p className="text-xs text-slate-600">
                Source:{' '}
                {s.url ? (
                  <a className={linkCls} href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.source}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  s.source
                )}
              </p>
              <div className="mt-2 flex items-center gap-2">
                {s.status === 'pending' ? (
                  <>
                    <button type="button" className={`${btn} bg-violet-700 text-white hover:bg-violet-800`} aria-label={`Accept ${s.field}`} onClick={() => accept(s.id)}>
                      Accept
                    </button>
                    <button type="button" className={`${btn} border border-slate-400 bg-white hover:bg-slate-100`} aria-label={`Dismiss ${s.field}`} onClick={() => dismiss(s.id)}>
                      Dismiss
                    </button>
                  </>
                ) : (
                  <span className="text-sm font-medium text-slate-700">
                    {s.status === 'accepted' ? '✓ Accepted' : 'Dismissed'}
                    {s.status === 'dismissed' && (
                      <button type="button" className={`${btn} ml-2 border border-slate-400 bg-white`} aria-label={`Accept ${s.field} anyway`} onClick={() => accept(s.id)}>
                        Accept anyway
                      </button>
                    )}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {notes.map((n, i) => (
            <li key={i} className={n.tone === 'caution' ? 'font-medium text-amber-900' : 'text-slate-800'}>
              {n.tone === 'caution' ? '⚠ ' : ''}
              <span className="font-medium">{n.source}:</span> {n.text}{' '}
              {n.url && (
                <a className={linkCls} href={n.url} target="_blank" rel="noopener noreferrer">
                  Open<span className="sr-only"> {n.source} (opens in a new tab)</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
