// CLINICAL CONTENT — exclusion and "only one" rules (data only).
//
// How the engine uses this file:
//  1. Each criterion is first tested on its own (met / not met).
//  2. Met criteria are then resolved one by one in RESOLUTION_ORDER (very strong → strong →
//     moderate → supporting). A met criterion is excluded if any rule says it is not used when
//     one of `ifAnyApplied` has ALREADY been applied. A criterion that was itself excluded never
//     excludes anything else. This makes the result deterministic.
//  3. Every code in `ifAnyApplied` must come earlier in RESOLUTION_ORDER than `excluded`
//     (checked by a unit test).

import type { CriterionCode, ExclusionRule } from './types';

const DOUBLE_COUNT = 'Both describe the same biological evidence, so counting both would double count.';

export const EXCLUSION_RULES: readonly ExclusionRule[] = [
  {
    excluded: 'OM1',
    ifAnyApplied: ['OS1', 'OS3'],
    source: 'SOP 7.3',
    ruleText: 'OM1 is not used if OS1 or OS3 applies.',
    rationale: DOUBLE_COUNT,
    derived: false,
  },
  {
    excluded: 'OM2',
    ifAnyApplied: ['OVS1'],
    source: 'SOP 7.3',
    ruleText: 'OM2 is not used if OVS1 applies.',
    rationale: DOUBLE_COUNT,
    derived: false,
  },
  {
    excluded: 'OM4',
    ifAnyApplied: ['OS1', 'OS3', 'OM1'],
    source: 'SOP 7.3',
    ruleText: 'OM4 is not used if OS1, OS3 or OM1 applies.',
    rationale: DOUBLE_COUNT,
    derived: false,
  },
  {
    excluded: 'OM3',
    ifAnyApplied: ['OM1', 'OM4'],
    source: 'SOP 7.3',
    ruleText: 'OM3 is not used if OM1 or OM4 applies.',
    rationale: DOUBLE_COUNT,
    derived: false,
  },
  // Only one hotspot tier. The engine derives a single tier from the counts, so these rules are a
  // safety net and never trigger through evaluate().
  {
    excluded: 'OM3',
    ifAnyApplied: ['OS3'],
    source: 'SOP 7.3',
    ruleText: 'Only one of OS3 / OM3 / OP3 (hotspot tier) can apply.',
    rationale: 'The hotspot tiers are levels of the same evidence; only the one matching the counts is used.',
    derived: false,
  },
  {
    excluded: 'OP3',
    ifAnyApplied: ['OS3', 'OM3'],
    source: 'SOP 7.3',
    ruleText: 'Only one of OS3 / OM3 / OP3 (hotspot tier) can apply.',
    rationale: 'The hotspot tiers are levels of the same evidence; only the one matching the counts is used.',
    derived: false,
  },
  // derived rule, confirm with clinical review
  {
    excluded: 'SBS1',
    ifAnyApplied: ['SBVS1'],
    source: 'Derived from SOP logic',
    ruleText: 'Population frequency: only the strongest of SBVS1 > SBS1 is applied.',
    rationale: 'A MAF above 5% is also above 1%; it is one observation and is counted once, at the higher level.',
    derived: true,
  },
  // derived rule, confirm with clinical review
  {
    excluded: 'OP4',
    ifAnyApplied: ['SBVS1', 'SBS1'],
    source: 'Derived from SOP logic',
    ruleText: 'OP4 cannot apply together with SBS1 or SBVS1.',
    rationale: 'A variant cannot be both rare and common in gnomAD; the measured frequency takes precedence.',
    derived: true,
  },
];

// Notes on SOP rules that are satisfied by construction in evaluate.ts (no data rule needed):
//  - "OP1 is counted once, however many tools agree": the tools are summarised into one verdict.
//  - OP1 and SBP1 are mutually exclusive; "mixed" predictions mean neither applies
//    (derived rule, confirm with clinical review).
//  - SBP2 applies only to synonymous variants (derived rule, confirm with clinical review).
//  - OVS1 requires a null variant type AND a bona fide TSG (derived rule, confirm with clinical review).

/** Fixed order in which met criteria are resolved: strongest first; within moderate, OM4 before
 *  OM3 because OM3 depends on whether OM4 applies. */
export const RESOLUTION_ORDER: readonly CriterionCode[] = [
  // very strong
  'OVS1',
  'SBVS1',
  // strong
  'OS1',
  'OS2',
  'OS3',
  'SBS1',
  'SBS2',
  // moderate
  'OM1',
  'OM2',
  'OM4',
  'OM3',
  // supporting
  'OP1',
  'OP2',
  'OP3',
  'OP4',
  'SBP1',
  'SBP2',
];

/** Criteria that describe opposite findings from the same evidence. In the guided steps they can
 *  never both be met (one input decides both); the calculator flags them if both are clicked. */
export const CONFLICTING_PAIRS: readonly { a: CriterionCode; b: CriterionCode; text: string; derived: boolean }[] = [
  // derived rule, confirm with clinical review
  { a: 'OP1', b: 'SBP1', text: 'Computational evidence cannot be all damaging (OP1) and all benign (SBP1) at once.', derived: true },
  { a: 'OS2', b: 'SBS2', text: 'Functional studies cannot show a damaging effect (OS2) and no damaging effect (SBS2) at once.', derived: true },
];
