// Small display helpers shared by the engine and UI. No clinical content.

import type { ClassBand } from './types';

const MINUS = '−';

/** +8, −4, 0 */
export function formatPoints(points: number): string {
  if (points > 0) return `+${points}`;
  if (points < 0) return `${MINUS}${Math.abs(points)}`;
  return '0';
}

/** Allele frequency fraction → percent string, e.g. 0.003 → "0.3%". */
export function formatMaf(fraction: number): string {
  const pct = fraction * 100;
  return `${Number(pct.toPrecision(3))}%`;
}

/** "6 to 9", "≥ 10", "≤ −7" */
export function formatBand(band: Pick<ClassBand, 'min' | 'max'>): string {
  if (band.min === null && band.max !== null) return `≤ ${formatSigned(band.max)}`;
  if (band.max === null && band.min !== null) return `≥ ${formatSigned(band.min)}`;
  if (band.min !== null && band.max !== null) return `${formatSigned(band.min)} to ${formatSigned(band.max)}`;
  return 'any';
}

function formatSigned(n: number): string {
  return n < 0 ? `${MINUS}${Math.abs(n)}` : String(n);
}
