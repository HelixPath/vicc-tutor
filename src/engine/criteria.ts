// CLINICAL CONTENT — criterion definitions (data only, no logic).
// Source: lab SOP "Oncogenicity classification of somatic variants (ClinGen/CGC/VICC)",
// Horak et al., Genet Med 2022. Do not change points or wording without clinical review.

import type { Criterion, CriterionCode } from './types';

export const CRITERIA: readonly Criterion[] = [
  // ---- Oncogenic ----
  {
    code: 'OVS1',
    points: 8,
    direction: 'oncogenic',
    strength: 'very strong',
    step: '6.2',
    text: 'Null variant (nonsense, frameshift, canonical ±1/2 splice, start loss, exon deletion) in a bona fide TSG',
  },
  {
    code: 'OS1',
    points: 4,
    direction: 'oncogenic',
    strength: 'strong',
    step: '6.4',
    text: 'Same amino acid change as a variant already classified oncogenic under this standard',
  },
  {
    code: 'OS2',
    points: 4,
    direction: 'oncogenic',
    strength: 'strong',
    step: '6.7',
    text: 'Well-established in vitro or in vivo functional studies show an oncogenic (damaging) effect',
  },
  {
    code: 'OS3',
    points: 4,
    direction: 'oncogenic',
    strength: 'strong',
    step: '6.5',
    text: 'Hotspot: ≥50 tumours with a change at this residue and ≥10 with this exact change',
  },
  {
    code: 'OM1',
    points: 2,
    direction: 'oncogenic',
    strength: 'moderate',
    step: '6.6',
    text: 'In a critical, well-established part of a functional domain (e.g., enzyme active site)',
  },
  {
    code: 'OM2',
    points: 2,
    direction: 'oncogenic',
    strength: 'moderate',
    step: '6.2',
    text: 'In-frame indel in an oncogene or TSG, or stop-loss in a TSG',
  },
  {
    code: 'OM3',
    points: 2,
    direction: 'oncogenic',
    strength: 'moderate',
    step: '6.5',
    text: 'Hotspot: <50 tumours at this residue but ≥10 with this exact change',
  },
  {
    code: 'OM4',
    points: 2,
    direction: 'oncogenic',
    strength: 'moderate',
    step: '6.4',
    text: 'A different missense at the same residue is already classified oncogenic',
  },
  {
    code: 'OP1',
    points: 1,
    direction: 'oncogenic',
    strength: 'supporting',
    step: '6.8',
    text: 'All computational evidence supports a damaging effect',
  },
  {
    code: 'OP2',
    points: 1,
    direction: 'oncogenic',
    strength: 'supporting',
    // TODO(clinical-review): which wizard step should collect OP2? Placed with gene role (6.2).
    step: '6.2',
    text: 'Gene causes a malignancy with a single genetic cause (e.g., RB1 in retinoblastoma)',
  },
  {
    code: 'OP3',
    points: 1,
    direction: 'oncogenic',
    strength: 'supporting',
    step: '6.5',
    text: 'Hotspot with this exact change in <10 tumours',
  },
  {
    code: 'OP4',
    points: 1,
    direction: 'oncogenic',
    strength: 'supporting',
    step: '6.3',
    text: 'Absent or extremely rare in gnomAD',
  },
  // ---- Benign ----
  {
    code: 'SBVS1',
    points: -8,
    direction: 'benign',
    strength: 'very strong',
    step: '6.3',
    text: 'MAF >5% in gnomAD',
  },
  {
    code: 'SBS1',
    points: -4,
    direction: 'benign',
    strength: 'strong',
    step: '6.3',
    text: 'MAF >1% in gnomAD',
  },
  {
    code: 'SBS2',
    points: -4,
    direction: 'benign',
    strength: 'strong',
    step: '6.7',
    text: 'Well-established functional studies show no damaging effect',
  },
  {
    code: 'SBP1',
    points: -1,
    direction: 'benign',
    strength: 'supporting',
    step: '6.8',
    text: 'All computational evidence suggests no effect',
  },
  {
    code: 'SBP2',
    points: -1,
    direction: 'benign',
    strength: 'supporting',
    step: '6.8',
    text: 'Synonymous variant with no predicted splicing effect',
  },
];

/** Variant types that count as "null" for OVS1. Exon deletion is a copy-number event (out of scope).
 *  TODO(clinical-review): confirm whether exon deletion should be offered as a null variant type. */
export const NULL_VARIANT_TYPES = ['nonsense', 'frameshift', 'canonical splice', 'start loss'] as const;

/** Population frequency thresholds (fractions). Strictly greater than. */
export const MAF_THRESHOLDS = {
  SBVS1: 0.05,
  SBS1: 0.01,
} as const;

/** Hotspot tier thresholds (SOP 6.5 / brief 4.2). */
export const HOTSPOT_THRESHOLDS = {
  residueStrong: 50, // atResidue >= 50 → strong tier possible
  exactMin: 10, // exact >= 10 → OS3 or OM3
} as const;

export const CRITERIA_BY_CODE: Readonly<Record<CriterionCode, Criterion>> = Object.fromEntries(
  CRITERIA.map((c) => [c.code, c]),
) as Record<CriterionCode, Criterion>;
