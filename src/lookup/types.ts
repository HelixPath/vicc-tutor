// Types for the online variant lookup. Fetched data is never scored directly: identity fields
// (gene, transcript, HGVS, coordinates) are filled in, everything else becomes a suggestion the
// resident must accept.

import type { GeneRole, GenomeBuild, SopStep, ToolName, VariantType } from '../engine/types';

export type SourceName =
  | 'Ensembl VEP'
  | 'Ensembl VEP (scores)'
  | 'Ensembl VEP (GRCh37)'
  | 'MyVariant.info'
  | 'gnomAD'
  | 'ClinVar'
  | 'UniProt'
  | 'cancerhotspots.org'
  | 'CIViC'
  | 'CIViC assertions'
  | 'ClinVar (same residue)'
  | 'MaveDB'
  | 'OncoKB gene list';

export type SourceStatus = 'ok' | 'not found' | 'failed' | 'skipped';

export interface Coords {
  chrom: string;
  pos: number;
  ref: string;
  alt: string;
}

export interface VariantIdentity {
  gene: string;
  transcript: string;
  cDot: string;
  /** Three-letter p. notation as computed by VEP, e.g. p.Ser676Leu ('' if none). */
  pDot: string;
  consequenceTerms: string[];
  grch38: Coords | null;
  grch37: Coords | null;
}

export type SuggestionTarget =
  | { kind: 'variantType'; value: VariantType }
  | { kind: 'gnomad'; absent: boolean; maxMaf: number | null; version: string }
  | { kind: 'toolScore'; tool: ToolName; score: string }
  | { kind: 'clinvar'; germlinePathogenic: boolean; note: string }
  | { kind: 'hotspotCounts'; atResidue: number; exact: number }
  | { kind: 'uniprotAccession'; accession: string }
  | { kind: 'domainDescription'; text: string }
  | { kind: 'geneRole'; role: GeneRole; oncokbType: string }
  | {
      kind: 'priorClassification';
      /** Same amino-acid change (OS1) or a different change at the same residue (OM4). */
      scope: 'same change' | 'same residue';
      db: 'ClinVar' | 'CIViC';
      gene: string;
      /** One-letter change as the database names it, e.g. "V600K". */
      variant: string;
      /** True when the other change is a missense (OM4 compares missense changes). */
      missense: boolean;
      /** e.g. "Oncogenic", "Likely oncogenic". */
      classification: string;
      /** Review status (ClinVar) or curation status (CIViC). */
      status: string;
      /** ClinVar accession or CIViC assertion id (AID…). */
      ref: string;
    };

export interface Suggestion {
  id: string;
  step: SopStep;
  /** What would be filled, e.g. "Highest population MAF". */
  field: string;
  /** Human-readable value. */
  value: string;
  /** Extra context for the resident (how the value was derived). */
  detail?: string;
  source: SourceName;
  url?: string;
  target: SuggestionTarget;
  status: 'pending' | 'accepted' | 'dismissed';
}

export interface LookupNote {
  step: SopStep;
  source: SourceName;
  text: string;
  url?: string;
  tone: 'info' | 'caution';
}

export interface LookupOutcome {
  identity: VariantIdentity | null;
  suggestions: Suggestion[];
  notes: LookupNote[];
  sources: Partial<Record<SourceName, SourceStatus>>;
  /** Fatal error (input could not be parsed or VEP could not resolve it). */
  error: string | null;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const buildCoords = (id: VariantIdentity, build: GenomeBuild): Coords | null => (build === 'GRCh37' ? id.grch37 : id.grch38);
