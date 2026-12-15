import { CLASS_BANDS } from '../engine/classify';
import { formatBand, formatPoints } from '../engine/format';
import type { EvaluationResult } from '../engine/types';
import { PointsBar } from './PointsBar';

function ScoreBody({ result }: { result: EvaluationResult }) {
  const band = CLASS_BANDS.find((b) => b.className === result.class);
  return (
    <div className="space-y-3">
      {result.scoringBlocked ? (
        <p className="font-semibold text-red-800">Scoring blocked: variant is out of scope.</p>
      ) : (
        <>
          <p aria-live="polite">
            <span className="text-3xl font-bold tabular-nums">{formatPoints(result.total)}</span>
            <span className="sr-only"> points, </span>
            <span className="block font-semibold">{band?.label}</span>
          </p>
          {band && <p className="text-sm text-slate-700">Band {formatBand(band)}</p>}
          <PointsBar total={result.total} />
        </>
      )}
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Applied</h3>
        {result.applied.length === 0 ? (
          <p className="text-sm text-slate-600">None yet.</p>
        ) : (
          <ul className="text-sm">
            {result.applied.map((a) => (
              <li key={a.code} className="flex justify-between gap-2 tabular-nums">
                <span>{a.code}</span>
                <span>{formatPoints(a.points)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {result.excluded.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Met, not counted</h3>
          <ul className="text-sm text-slate-700">
            {result.excluded.map((x) => (
              <li key={x.code}>
                {x.code} (excluded by {x.excludedBy})
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.warnings.length > 0 && (
        <p className="rounded bg-amber-100 px-2 py-1 text-sm font-medium text-amber-900">
          {result.warnings.length} warning{result.warnings.length > 1 ? 's' : ''}: see Score and classify
        </p>
      )}
    </div>
  );
}

export function ScoreSidebar({ result }: { result: EvaluationResult }) {
  return (
    <aside aria-label="Live score" className="rounded-lg border border-slate-300 bg-white">
      {/* Collapsible on narrow screens */}
      <details className="lg:hidden" open={false}>
        <summary className="cursor-pointer px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-blue-700">
          Live score: {result.scoringBlocked ? 'blocked' : `${formatPoints(result.total)} (${result.class})`}
        </summary>
        <div className="border-t border-slate-200 p-4">
          <ScoreBody result={result} />
        </div>
      </details>
      <div className="hidden p-4 lg:block">
        <h2 className="mb-2 text-lg font-semibold">Live score</h2>
        <ScoreBody result={result} />
      </div>
    </aside>
  );
}
