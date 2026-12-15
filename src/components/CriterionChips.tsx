import { useState } from 'react';
import { CRITERIA_BY_CODE } from '../engine/criteria';
import { formatPoints } from '../engine/format';
import type { CriterionCode, EvaluationResult } from '../engine/types';

export interface ChipInfo {
  code: CriterionCode;
  points: number;
  status: 'applied' | 'excluded' | 'notMet' | 'na';
  reason: string;
}

export function chipInfo(code: CriterionCode, r: EvaluationResult): ChipInfo {
  const points = CRITERIA_BY_CODE[code].points;
  const a = r.applied.find((x) => x.code === code);
  if (a) return { code, points, status: 'applied', reason: a.reason };
  const x = r.excluded.find((e) => e.code === code);
  if (x) return { code, points, status: 'excluded', reason: x.reason };
  const n = r.notMet.find((e) => e.code === code)!;
  return { code, points, status: n.notApplicable ? 'na' : 'notMet', reason: n.reason };
}

const STYLE: Record<ChipInfo['status'], string> = {
  applied: 'bg-green-100 text-green-900 border-green-700',
  excluded: 'bg-amber-100 text-amber-900 border-amber-700',
  notMet: 'bg-white text-slate-800 border-slate-500',
  na: 'bg-slate-100 text-slate-600 border-slate-400 border-dashed',
};

const STATUS_LABEL: Record<ChipInfo['status'], string> = {
  applied: 'applied',
  excluded: 'met, not counted',
  notMet: 'not met',
  na: 'not applicable',
};

const ICON: Record<ChipInfo['status'], string> = { applied: '✓', excluded: '⊘', notMet: '○', na: '–' };

export function CriterionChips({ codes, result }: { codes: CriterionCode[]; result: EvaluationResult }) {
  const [open, setOpen] = useState<CriterionCode | null>(null);
  if (codes.length === 0) return null;
  const chips = codes.map((c) => chipInfo(c, result));
  const openChip = chips.find((c) => c.code === open);

  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Criteria this step can trigger</h3>
      <ul className="mt-2 flex flex-wrap gap-2" aria-live="polite">
        {chips.map((c) => (
          <li key={c.code}>
            <button
              type="button"
              title={c.reason}
              aria-expanded={open === c.code}
              aria-controls="chip-reason"
              onClick={() => setOpen(open === c.code ? null : c.code)}
              className={`rounded-full border px-3 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${STYLE[c.status]}`}
            >
              <span aria-hidden="true">{ICON[c.status]} </span>
              {c.code} {formatPoints(c.points)}
              <span className="sr-only">, {STATUS_LABEL[c.status]}</span>
            </button>
          </li>
        ))}
      </ul>
      <div id="chip-reason" className="mt-2 min-h-6 text-sm text-slate-800">
        {openChip ? (
          <p>
            <strong>
              {openChip.code} ({STATUS_LABEL[openChip.status]}):
            </strong>{' '}
            {openChip.reason}
          </p>
        ) : (
          <p className="text-slate-600">Select a criterion to see why it is or isn't met.</p>
        )}
      </div>
    </div>
  );
}
