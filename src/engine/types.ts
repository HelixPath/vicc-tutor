// Data model for the VICC oncogenicity engine. Pure types, no logic.

export type CriterionCode =
  | 'OVS1'
  | 'OS1'
  | 'OS2'
  | 'OS3'
  | 'OM1'
  | 'OM2'
  | 'OM3'
  | 'OM4'
  | 'OP1'
  | 'OP2'
  | 'OP3'
  | 'OP4'
  | 'SBVS1'
  | 'SBS1'
  | 'SBS2'
  | 'SBP1'
  | 'SBP2';

export type Strength = 'very strong' | 'strong' | 'moderate' | 'supporting';
export type Direction = 'oncogenic' | 'benign';

/** SOP wizard step numbers. */
export type SopStep = '6.1' | '6.2' | '6.3' | '6.4' | '6.5' | '6.6' | '6.7' | '6.8' | '6.9';

export interface Criterion {
  code: CriterionCode;
  points: number;
  direction: Direction;
  strength: Strength;
  /** Criterion wording from the SOP. */
  text: string;
  /** Wizard step where the evidence for this criterion is collected. */
  step: SopStep;
}

export interface ExclusionRule {
  /** Criterion that is not counted... */
  excluded: CriterionCode;
  /** ...if any of these has already been applied. */
  ifAnyApplied: CriterionCode[];
  /** SOP section, or "derived" for rules inferred from the SOP's logic. */
  source: string;
  /** Plain-language statement of the rule. */
  ruleText: string;
  /** Why the rule exists (teaching text). */
  rationale: string;
  /** true = implementation rule derived from the SOP's logic, needs clinical review. */
  derived: boolean;
}

export type ClassName = 'Oncogenic' | 'Likely oncogenic' | 'VUS' | 'Likely benign' | 'Benign';

export interface ClassBand {
  className: ClassName;
  /** Inclusive lower bound; null = no lower bound. */
  min: number | null;
  /** Inclusive upper bound; null = no upper bound. */
  max: number | null;
  /** Full display label. */
  label: string;
}

// ---------------------------------------------------------------------------
// Evidence (what the resident enters)
// ---------------------------------------------------------------------------

/** Where a piece of evidence came from. searchDate is ISO yyyy-mm-dd. */
export interface SourceRef {
  source: string;
  searchDate: string;
}

/** A yes/no finding with its documentation. null = not assessed. */
export interface Finding {
  value: boolean | null;
  ref: SourceRef;
  note: string;
}

export type ArtefactConcern = 'none' | 'repeat' | 'homopolymer' | 'other';
export type GenomeBuild = 'GRCh37' | 'GRCh38';
export type VariantType =
  | 'missense'
  | 'nonsense'
  | 'frameshift'
  | 'canonical splice'
  | 'start loss'
  | 'stop loss'
  | 'in-frame indel'
  | 'synonymous'
  | 'other'
  // Out of scope for this SOP (section 2): selecting these blocks scoring.
  | 'copy number change'
  | 'fusion';
export type GeneRole = 'oncogene' | 'TSG' | 'both' | 'unknown';
export type GnomadStatus = 'absent' | 'extremely rare' | 'present';
export type FunctionalResult = 'damaging' | 'no damaging effect' | 'none' | 'conflicting';
export type ToolPrediction = 'damaging' | 'benign' | 'uncertain';
export type ToolName = 'REVEL' | 'AlphaMissense' | 'CADD' | 'SpliceAI';
export type HotspotSource = 'cancerhotspots.org' | 'COSMIC' | '';

export interface CallQuality {
  /** Variant allele fraction, percent (0–100). */
  vaf: number | null;
  depth: number | null;
  altReads: number | null;
  /** Assay limit of detection expressed as VAF, percent. */
  assayLodVaf: number | null;
  /** Minimum depth from the assay validation (resident enters it; no default). */
  assayMinDepth: number | null;
  /** Minimum alt reads from the assay validation (resident enters it; no default). */
  assayMinAltReads: number | null;
  artefactConcern: ArtefactConcern;
  artefactNote: string;
  ref: SourceRef;
}

export interface VariantInfo {
  genomeBuild: GenomeBuild;
  chrom: string;
  pos: number | null;
  ref: string;
  alt: string;
  gene: string;
  /** RefSeq transcript with version, e.g. NM_000251.3. */
  transcript: string;
  cDot: string;
  pDot: string;
  variantType: VariantType | null;
  geneRole: GeneRole | null;
  geneRoleRef: SourceRef;
  bonaFideTsg: Finding;
}

export interface Population {
  gnomadStatus: GnomadStatus | null;
  /** Highest population allele frequency as a fraction (0–1), as gnomAD displays it. */
  maxMaf: number | null;
  gnomadVersion: string;
  ref: SourceRef;
}

export interface PriorKnowledge {
  sameAaChangeOncogenic: Finding;
  differentMissenseSameResidueOncogenic: Finding;
  /** ClinVar lists a germline pathogenic / likely pathogenic entry (context only). */
  clinvarGermlinePathogenic: boolean;
  clinvarNote: string;
}

export interface Hotspot {
  tumoursAtResidue: number | null;
  tumoursWithExactChange: number | null;
  hotspotSource: HotspotSource;
  ref: SourceRef;
}

export interface Domain {
  criticalDomain: boolean | null;
  domainDescription: string;
  uniprotAccession: string;
  ref: SourceRef;
}

export interface Functional {
  functionalResult: FunctionalResult | null;
  pmids: string;
  maveDbNotes: string;
  ref: SourceRef;
}

export interface ToolEntry {
  prediction: ToolPrediction | null;
  /** Free text score as shown by the tool, e.g. "0.82". */
  score: string;
  ref: SourceRef;
}

export interface Computational {
  tools: Record<ToolName, ToolEntry>;
}

/** Context only — never scored. */
export interface Context {
  ihc: string;
  msiStatus: string;
  tmb: string;
}

export interface CaseEvidence {
  callQuality: CallQuality;
  variant: VariantInfo;
  population: Population;
  prior: PriorKnowledge;
  hotspot: Hotspot;
  domain: Domain;
  functional: Functional;
  computational: Computational;
  /** OP2: gene causes a malignancy with a single genetic cause. */
  singleCauseGene: Finding;
  context: Context;
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export interface EvidenceRef {
  label: string;
  source: string;
  searchDate: string;
}

export interface AppliedCriterion {
  code: CriterionCode;
  points: number;
  reason: string;
  evidenceRefs: EvidenceRef[];
}

export interface ExcludedCriterion {
  code: CriterionCode;
  points: number;
  reason: string;
  excludedBy: CriterionCode;
  rule: ExclusionRule;
}

export interface NotMetCriterion {
  code: CriterionCode;
  reason: string;
  /** true when the criterion cannot apply to this variant at all (e.g. SBP2 for a missense). */
  notApplicable: boolean;
}

export type CriterionStatus = 'applied' | 'excluded' | 'notMet';

export type HotspotTier = 'OS3' | 'OM3' | 'OP3' | null;
export type HotspotBranch = 'os3' | 'om3' | 'op3' | 'none-zero' | 'none-missing' | 'none-residue-missing';

export type ComputationalSummary = 'all damaging' | 'all benign' | 'mixed' | 'none entered';

export type WarningCode =
  | 'germline'
  | 'lowVaf'
  | 'lowDepth'
  | 'lowAltReads'
  | 'artefact'
  | 'missingDocs'
  | 'clinvarGermline'
  | 'outOfScope'
  | 'hotspotCounts'
  | 'tsgRoleConflict'
  | 'gnomadConflict';

export interface Warning {
  code: WarningCode;
  text: string;
}

export interface TraceStep {
  n: number;
  kind: 'scope' | 'criterion' | 'exclusion' | 'sum' | 'class' | 'warning';
  step?: SopStep;
  code?: CriterionCode;
  text: string;
}

export interface EvaluationResult {
  /** true when the variant is out of scope (CNV, fusion): nothing is scored. */
  scoringBlocked: boolean;
  applied: AppliedCriterion[];
  excluded: ExcludedCriterion[];
  notMet: NotMetCriterion[];
  total: number;
  class: ClassName | null;
  classBand: { min: number | null; max: number | null } | null;
  warnings: Warning[];
  trace: TraceStep[];
  statusByCode: Record<CriterionCode, CriterionStatus>;
  hotspot: { tier: HotspotTier; branch: HotspotBranch; explanation: string };
  computational: { summary: ComputationalSummary; explanation: string };
}
