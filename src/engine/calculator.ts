// Click calculator: the resident picks criteria directly; the same exclusion rules and class bands
// as the guided steps decide what counts. Pure functions.

import { classify } from './classify';
import { CRITERIA_BY_CODE } from './criteria';
import { resolveExclusions, type Resolution } from './evaluate';
import { CONFLICTING_PAIRS } from './exclusions';
import type { ClassBand, CriterionCode } from './types';

export interface CalculatorResult {
  applied: { code: CriterionCode; points: number }[];
  excluded: Resolution['excluded'];
  /** Pairs that describe opposite findings and cannot both be selected. */
  conflicts: (typeof CONFLICTING_PAIRS)[number][];
  total: number;
  band: ClassBand;
}

export function calculate(selected: Iterable<CriterionCode>): CalculatorResult {
  const met = new Set(selected);
  const res = resolveExclusions(met);
  const applied = res.applied.map((code) => ({ code, points: CRITERIA_BY_CODE[code].points }));
  const total = applied.reduce((s, a) => s + a.points, 0);
  const conflicts = CONFLICTING_PAIRS.filter((p) => met.has(p.a) && met.has(p.b));
  return { applied, excluded: res.excluded, conflicts, total, band: classify(total) };
}
