// Basic results view for step 6.9. M3 expands this into the full explanation panel.

import { fill, T } from '../content/templates';
import { CLASS_BANDS } from '../engine/classify';
import { formatBand, formatPoints } from '../engine/format';
import type { EvaluationResult } from '../engine/types';

const th = 'border-b border-slate-300 px-2 py-1 text-left text-sm font-semibold';
const td = 'border-b border-slate-200 px-2 py-1 align-top text-sm';

export function ResultsSummary({ result }: { result: EvaluationResult }) {
  const band = CLASS_BANDS.find((b) => b.className === result.class);
  return (
    <div className="space-y-5">
      <p className="rounded-lg bg-slate-900 px-4 py-3 text-lg font-semibold text-white">
        {result.scoringBlocked || !band
          ? T.summary.blocked
          : fill(T.summary.line, { total: formatPoints(result.total), label: band.label, band: formatBand(band) })}
      </p>

      {result.warnings.length > 0 && (
        <section className="rounded border border-amber-700 bg-amber-50 p-3" aria-labelledby="warn-h">
          <h3 id="warn-h" className="font-semibold text-amber-900">
            Warnings (not scored)
          </h3>
          <ul className="ml-5 list-disc text-sm text-slate-900">
            {result.warnings.map((w, i) => (
              <li key={i}>{w.text}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="applied-h">
        <h3 id="applied-h" className="font-semibold">
          Applied criteria
        </h3>
        {result.applied.length === 0 ? (
          <p className="text-sm text-slate-700">No criteria applied.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Code</th>
                  <th className={th}>Points</th>
                  <th className={th}>Reason</th>
                  <th className={th}>Source</th>
                  <th className={th}>Search date</th>
                </tr>
              </thead>
              <tbody>
                {result.applied.map((a) => (
                  <tr key={a.code}>
                    <td className={td + ' font-semibold'}>{a.code}</td>
                    <td className={td + ' tabular-nums'}>{formatPoints(a.points)}</td>
                    <td className={td}>{a.reason}</td>
                    <td className={td}>{a.evidenceRefs.map((r) => r.source || '—').join('; ')}</td>
                    <td className={td}>{a.evidenceRefs.map((r) => r.searchDate || '—').join('; ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {result.excluded.length > 0 && (
        <section aria-labelledby="excl-h">
          <h3 id="excl-h" className="font-semibold">
            Met but not counted
          </h3>
          <ul className="ml-5 list-disc text-sm">
            {result.excluded.map((x) => (
              <li key={x.code}>{x.reason}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded border border-slate-300 p-3">
        <summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-blue-700">
          Not met ({result.notMet.length})
        </summary>
        <ul className="mt-2 ml-5 list-disc text-sm">
          {result.notMet.map((n) => (
            <li key={n.code}>
              <strong>{n.code}</strong>: {n.reason}
            </li>
          ))}
        </ul>
      </details>

      <details className="rounded border border-slate-300 p-3">
        <summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-blue-700">
          Step-by-step reasoning
        </summary>
        <ol className="mt-2 ml-5 list-decimal space-y-1 text-sm">
          {result.trace.map((t) => (
            <li key={t.n}>{t.text}</li>
          ))}
        </ol>
      </details>
    </div>
  );
}
