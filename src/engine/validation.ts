// Input format validators (formats only — no clinical rules).

/** RefSeq mRNA transcript with version, e.g. NM_000251.3.
 *  TODO(clinical-review): should Ensembl (ENST…) transcripts also be accepted? */
export const TRANSCRIPT_PATTERN = /^NM_\d+\.\d+$/;

export function isValidTranscript(value: string): boolean {
  return TRANSCRIPT_PATTERN.test(value.trim());
}

export const CHROMOSOME_PATTERN = /^(chr)?([1-9]|1\d|2[0-2]|X|Y|M|MT)$/i;

export function isValidChrom(value: string): boolean {
  return CHROMOSOME_PATTERN.test(value.trim());
}

/** Strip a leading "chr" prefix. */
export function normalizeChrom(value: string): string {
  return value.trim().replace(/^chr/i, '');
}

export function isValidAllele(value: string): boolean {
  return /^[ACGTN]+$/i.test(value.trim());
}

/** ISO date yyyy-mm-dd. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}
