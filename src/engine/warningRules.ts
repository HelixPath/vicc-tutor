// CLINICAL CONTENT — configuration for non-scoring warnings (SOP 6.1, 6.4, 9.1, 9.3).
// Warning wording lives in src/content/templates.ts.

/** Cancer-predisposition genes that trigger the possible-germline warning.
 *  TODO(clinical-review): brief lists "MSH2, MLH1, MSH6, PMS2, BRCA1, BRCA2, TP53, etc." — confirm full list. */
export const GERMLINE_GENES: readonly string[] = ['MSH2', 'MLH1', 'MSH6', 'PMS2', 'BRCA1', 'BRCA2', 'TP53'];

/** VAF windows (percent, inclusive) suggesting possible germline origin.
 *  TODO(clinical-review): brief says "about 40–60% or ≥90%"; exact bounds to confirm. */
export const GERMLINE_VAF_WINDOWS: readonly { min: number; max: number }[] = [
  { min: 40, max: 60 },
  { min: 90, max: 100 },
];
