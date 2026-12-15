// CLINICAL CONTENT — class cut-offs (SOP classification table). Edit CLASS_BANDS only.

import type { ClassBand } from './types';

export const CLASS_BANDS: readonly ClassBand[] = [
  { className: 'Oncogenic', min: 10, max: null, label: 'Oncogenic' },
  { className: 'Likely oncogenic', min: 6, max: 9, label: 'Likely oncogenic' },
  { className: 'VUS', min: 0, max: 5, label: 'Variant of uncertain significance (VUS)' },
  { className: 'Likely benign', min: -6, max: -1, label: 'Likely benign' },
  { className: 'Benign', min: null, max: -7, label: 'Benign' },
];

/** Map a points total to its class band. Totals are integers. */
export function classify(total: number): ClassBand {
  const band = CLASS_BANDS.find(
    (b) => (b.min === null || total >= b.min) && (b.max === null || total <= b.max),
  );
  if (!band) throw new Error(`No class band covers total ${total}`);
  return band;
}
