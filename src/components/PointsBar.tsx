import { CLASS_BANDS } from '../engine/classify';
import { formatPoints } from '../engine/format';
import type { ClassName } from '../engine/types';

export const BAR_MIN = -8;
export const BAR_MAX = 16;

export const BAND_COLOUR: Record<ClassName, string> = {
  Benign: 'bg-emerald-300',
  'Likely benign': 'bg-emerald-100',
  VUS: 'bg-slate-200',
  'Likely oncogenic': 'bg-rose-100',
  Oncogenic: 'bg-rose-300',
};

const SHORT: Record<ClassName, string> = {
  Benign: 'B',
  'Likely benign': 'LB',
  VUS: 'VUS',
  'Likely oncogenic': 'LO',
  Oncogenic: 'O',
};

export const pct = (x: number) => ((Math.min(BAR_MAX, Math.max(BAR_MIN, x)) - BAR_MIN) / (BAR_MAX - BAR_MIN)) * 100;

/** Background of class bands on the −8…+16 scale. Totals are integers, so band edges sit at ±0.5. */
export function BandBackground() {
  return (
    <>
      {CLASS_BANDS.map((b) => {
        const lo = pct((b.min ?? BAR_MIN) - (b.min === null ? 0 : 0.5));
        const hi = pct((b.max ?? BAR_MAX) + (b.max === null ? 0 : 0.5));
        return (
          <div
            key={b.className}
            className={`absolute inset-y-0 ${BAND_COLOUR[b.className]} flex items-end justify-center`}
            style={{ left: `${lo}%`, width: `${hi - lo}%` }}
          >
            <span className="text-[11px] font-semibold text-slate-800">{SHORT[b.className]}</span>
          </div>
        );
      })}
    </>
  );
}

export function PointsBar({ total }: { total: number }) {
  const clamped = total < BAR_MIN || total > BAR_MAX;
  return (
    <figure aria-label={`Points scale from ${BAR_MIN} to +${BAR_MAX} with the current total ${formatPoints(total)} marked`}>
      <div className="relative h-8 overflow-hidden rounded border border-slate-400" aria-hidden="true">
        <BandBackground />
        <div className="absolute inset-y-0 w-0.5 bg-slate-900" style={{ left: `calc(${pct(total)}% - 1px)` }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-700" aria-hidden="true">
        <span>{formatPoints(BAR_MIN)}</span>
        <span>0</span>
        <span>{formatPoints(BAR_MAX)}</span>
      </div>
      {clamped && <figcaption className="text-xs text-slate-700">Total is outside the scale shown; marker sits at the edge.</figcaption>}
    </figure>
  );
}
