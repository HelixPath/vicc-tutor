// CLINICAL CONTENT — explanation wording used by the engine.
// Edit the text freely; keep the {placeholders} (they are filled in by the engine).
// Canadian spelling. Neutral, precise language.

export const T = {
  common: {
    notRecorded: '{what} not recorded yet.',
    blocked: 'Not scored: "{type}" is outside the scope of this SOP (see SOP section 2).',
  },

  OVS1: {
    met: '{type} variant in {gene}, which is recorded as a bona fide tumour suppressor gene.',
    notNull: 'Not applicable: variant is {type}, not a null variant.',
    notTsg: '{type} is a null variant, but {gene} is not recorded as a bona fide tumour suppressor gene.',
    tsgUnknown: '{type} is a null variant, but bona fide TSG status of {gene} is not recorded yet.',
  },

  OS1: {
    met: 'The same amino acid change is already classified oncogenic under this standard.',
    no: 'No variant with the same amino acid change is recorded as oncogenic under this standard.',
  },

  OM4: {
    met: 'A different missense change at the same residue is already classified oncogenic.',
    no: 'No different missense change at this residue is recorded as oncogenic.',
  },

  functional: {
    OS2met: 'Well-established functional studies show a damaging effect.',
    SBS2met: 'Well-established functional studies show no damaging effect.',
    none: 'No well-established functional studies recorded.',
    conflicting: 'Functional studies conflict, so neither OS2 nor SBS2 applies.',
    seeSBS2: 'Functional studies show no damaging effect (see SBS2).',
    seeOS2: 'Functional studies show a damaging effect (see OS2).',
  },

  hotspot: {
    os3: '{residue} tumours with a change at this residue (≥50) and {exact} with this exact change (≥10): OS3 branch.',
    om3: '{residue} tumours with a change at this residue (<50) and {exact} with this exact change (≥10): OM3 branch.',
    op3: '{exact} tumour(s) with this exact change (fewer than 10): OP3 branch.',
    noneZero: 'No tumours with this exact change: no hotspot criterion applies.',
    noneMissing: 'Hotspot counts not recorded yet.',
    noneResidueMissing:
      '{exact} tumours with this exact change (≥10), but the count at this residue is needed to choose between OS3 and OM3.',
    met: 'Hotspot tier {tier}. {explanation}',
    otherTier: 'Not this tier. {explanation}',
  },

  OM1: {
    met: 'Variant lies in a critical, well-established part of a functional domain{desc}.',
    no: 'Not recorded as lying in a critical, well-established part of a functional domain.',
  },

  OM2: {
    metIndel: 'In-frame indel in a gene recorded as {role}.',
    metStopLoss: 'Stop-loss in a gene recorded as {role}.',
    notApplicable: 'Not applicable: variant is {type}; OM2 covers in-frame indels and stop-loss variants.',
    indelRole: 'In-frame indel, but the gene role is {role}; OM2 needs an oncogene or TSG.',
    stopLossRole: 'Stop-loss counts for OM2 only in a TSG; the gene role is {role}.',
  },

  computational: {
    allDamaging: 'All {n} prediction(s) entered ({tools}) support a damaging effect.',
    allBenign: 'All {n} prediction(s) entered ({tools}) suggest no effect.',
    mixed: 'Predictions are mixed ({detail}), so neither OP1 nor SBP1 applies.',
    none: 'No computational predictions entered yet.',
    OP1met: 'All {n} prediction(s) entered ({tools}) support a damaging effect. OP1 is counted once, however many tools agree.',
    SBP1met: 'All {n} prediction(s) entered ({tools}) suggest no effect. SBP1 is counted once, however many tools agree.',
    seeSBP1: 'All predictions suggest no effect (see SBP1).',
    seeOP1: 'All predictions support a damaging effect (see OP1).',
  },

  OP2: {
    met: 'Gene is recorded as causing a malignancy with a single genetic cause{note}.',
    no: 'Gene is not recorded as causing a malignancy with a single genetic cause.',
  },

  population: {
    OP4met: 'gnomAD status: {status}.',
    OP4present: 'Variant is present in gnomAD{maf}, so it is not absent or extremely rare.',
    SBVS1met: 'Highest population MAF {maf} is above 5%.',
    SBVS1no: 'Highest population MAF {maf} is not above 5%.',
    SBS1met: 'Highest population MAF {maf} is above 1%.',
    SBS1no: 'Highest population MAF {maf} is not above 1%.',
  },

  SBP2: {
    met: 'Synonymous variant and SpliceAI predicts no splicing effect.',
    notApplicable: 'Not applicable: variant is {type}; SBP2 is for synonymous variants only.',
    spliceNotBenign: 'Synonymous, but SpliceAI is recorded as "{prediction}"; SBP2 needs no predicted splicing effect.',
    spliceMissing: 'Synonymous; SpliceAI prediction not recorded yet.',
  },

  excluded:
    '{code} ({points}) was met but not counted because {by} already applies ({source}: {ruleText}). {rationale}',

  trace: {
    scopeOk: 'Scope check: variant type "{type}" is within the scope of this SOP, so scoring proceeds.',
    scopeMissing: 'Scope check: variant type not recorded yet; criteria that depend on it cannot be assessed.',
    scopeBlocked: 'Scope check: "{type}" is outside the scope of this SOP (section 2). Scoring stops here.',
    criterionMet: 'Step {step}, {code} ({points}): met. {reason}',
    criterionNotMet: 'Step {step}, {code} ({points}): not met. {reason}',
    exclusion: 'Exclusion check: {reason}',
    noExclusions: 'Exclusion check: no met criterion overlaps another, so nothing is excluded.',
    sum: 'Adding the counted criteria: {parts} = {total}.',
    sumNone: 'No criteria were counted, so the total is 0.',
    class: 'A total of {total} falls in the {label} band ({band}).',
    warning: 'Note (not scored): {text}',
  },

  warnings: {
    germline:
      'Possible germline origin (VAF {vaf}% in {gene}, a cancer-predisposition gene). Consider a comment recommending genetic counselling and germline testing, per lab policy (SOP 9.3).',
    lowVaf: 'VAF {vaf}% is below the assay limit of detection ({lod}%). Call may not be reliable (SOP 6.1).',
    lowDepth: 'Depth {depth} is below the assay minimum ({min}). Call may not be reliable (SOP 6.1).',
    lowAltReads: 'Alt reads {alt} are below the assay minimum ({min}). Call may not be reliable (SOP 6.1).',
    artefact: 'Artefact concern recorded: {kind}{note}. Call may not be reliable (SOP 6.1).',
    missingDocs: 'Missing documentation (SOP 9.1): {code} is applied but "{label}" has no {missing}.',
    clinvarGermline:
      'ClinVar lists a germline pathogenic entry. A germline pathogenic call is not the same as a somatic oncogenic call (SOP 6.4).',
    outOfScope: '"{type}" is outside the scope of this SOP. Scoring is blocked; see SOP section 2.',
    hotspotCounts:
      'Tumours with the exact change ({exact}) exceed tumours with a change at the residue ({residue}). Check the hotspot counts.',
    tsgRoleConflict: 'Gene is recorded as a bona fide TSG, but its role is set to oncogene. Check the gene role.',
    gnomadConflict: 'gnomAD status is "absent" but a MAF of {maf} is entered. Check the population data.',
  },

  summary: {
    line: 'Total {total} → {label} (band {band}).',
    blocked: 'Not scored: the variant type is outside the scope of this SOP (see SOP section 2).',
  },

  /** Labels used in missing-documentation warnings and evidence references. */
  evidenceLabels: {
    bonaFideTsg: 'Bona fide TSG status',
    geneRole: 'Gene role',
    sameAa: 'Same amino acid change classified oncogenic',
    differentMissense: 'Different missense at same residue classified oncogenic',
    functional: 'Functional studies',
    hotspot: 'Hotspot counts',
    domain: 'Functional domain',
    population: 'gnomAD population data',
    singleCause: 'Single-cause malignancy gene',
    tool: '{tool} prediction',
  },
} as const;

/** Fill {placeholders} in a template. Unknown placeholders are left as-is. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? String(vars[key]) : m));
}
