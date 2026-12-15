import type { SourceName } from '../lookup/types';
import { useCaseStore } from '../store/caseStore';

const linkCls = 'text-blue-800 underline hover:text-blue-950';

/** What the online lookup found, as plain facts grouped by source. Nothing here is scored:
 *  the resident decides which criteria apply and clicks them in the calculator. */
export function FoundOnline() {
  const lookup = useCaseStore((s) => s.lookup);
  if (lookup.status !== 'done' || (lookup.suggestions.length === 0 && lookup.notes.length === 0)) return null;

  const sources: SourceName[] = [];
  for (const x of [...lookup.suggestions, ...lookup.notes]) if (!sources.includes(x.source)) sources.push(x.source);

  return (
    <section aria-labelledby="found-h" className="rounded-lg border-l-4 border-violet-700 bg-violet-50 p-4">
      <h3 id="found-h" className="text-lg font-semibold text-violet-950">
        Found online ({lookup.fetchedOn})
      </h3>
      <p className="text-sm text-slate-800">Facts to check on the source page. Nothing here is scored: you decide which criteria apply.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {sources.map((src) => (
          <div key={src} className="rounded border border-violet-200 bg-white p-3">
            <h4 className="font-semibold">{src}</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {lookup.suggestions
                .filter((s) => s.source === src)
                .map((s) => (
                  <li key={s.id}>
                    <span className="font-medium">{s.field}:</span> <span className="font-mono">{s.value}</span>
                    {s.detail && <span className="block text-slate-700">{s.detail}</span>}
                    {s.url && (
                      <a className={linkCls} href={s.url} target="_blank" rel="noopener noreferrer">
                        Open source<span className="sr-only"> for {s.field} (opens in a new tab)</span>
                      </a>
                    )}
                  </li>
                ))}
              {lookup.notes
                .filter((n) => n.source === src)
                .map((n, i) => (
                  <li key={i} className={n.tone === 'caution' ? 'font-medium text-amber-900' : 'text-slate-800'}>
                    {n.tone === 'caution' && <span aria-hidden="true">⚠ </span>}
                    {n.text}{' '}
                    {n.url && (
                      <a className={linkCls} href={n.url} target="_blank" rel="noopener noreferrer">
                        Open<span className="sr-only"> {n.source} (opens in a new tab)</span>
                      </a>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
