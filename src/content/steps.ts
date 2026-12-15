// CLINICAL CONTENT — SOP step titles, teaching text and help copy for the wizard.
// TODO(clinical-review): teaching text is a draft written from the project brief; check against the SOP.

import type { ResourceId } from '../engine/links';
import type { CriterionCode, SopStep } from '../engine/types';

export interface StepContent {
  id: SopStep;
  title: string;
  /** "What you're doing and why" — 2–4 sentences. */
  teaching: string;
  /** Criteria this step can trigger (chips). */
  criteria: CriterionCode[];
  /** "Where to look" deep links. */
  resources: ResourceId[];
}

export const STEPS: readonly StepContent[] = [
  {
    id: '6.1',
    title: 'Check the call is real',
    teaching:
      'Before interpreting a variant, make sure the call itself is trustworthy. Compare the VAF, read depth and alt reads with the limits of your assay, and look for signs of a sequencing artefact such as a homopolymer or repeat. A VAF near 50% or near 100% in a cancer-predisposition gene can hint at germline origin. Nothing on this step adds points, but it can raise warnings.',
    criteria: [],
    resources: ['ucsc'],
  },
  {
    id: '6.2',
    title: 'Decode the variant',
    teaching:
      'Record the variant exactly: genome build, position, alleles, gene, transcript with version, and HGVS c. and p. notation. The variant type and the role of the gene decide which criteria are even possible: a null variant can only score OVS1 in a bona fide tumour suppressor gene, and OM2 needs an in-frame indel or a stop-loss.',
    criteria: ['OVS1', 'OM2', 'OP2'],
    resources: ['oncokbGene', 'clingen'],
  },
  {
    id: '6.3',
    title: 'Population frequency',
    teaching:
      'A variant that is common in the general population is unlikely to drive cancer. Look the variant up in gnomAD and record its status and the highest population allele frequency. A frequency above 1% or 5% scores against oncogenicity; absence or extreme rarity adds a supporting point.',
    criteria: ['OP4', 'SBS1', 'SBVS1'],
    resources: ['genebe', 'gnomad'],
  },
  {
    id: '6.4',
    title: 'Prior knowledge of this variant',
    teaching:
      'Check whether this exact amino acid change, or a different missense change at the same residue, has already been classified oncogenic under this standard. ClinVar germline classifications are useful context, but a germline pathogenic call is not the same as a somatic oncogenic call.',
    criteria: ['OS1', 'OM4'],
    resources: ['genebe', 'oncokbVariant', 'civic', 'clinvar'],
  },
  {
    id: '6.5',
    title: 'Hotspot',
    teaching:
      'Recurrence of the same change across many tumours suggests positive selection. Record how many tumours carry a change at this residue and how many carry this exact change. The app derives one hotspot tier (OS3, OM3 or OP3) from the two counts; only one tier can apply.',
    criteria: ['OS3', 'OM3', 'OP3'],
    resources: ['cancerhotspots', 'cosmic'],
  },
  {
    id: '6.6',
    title: 'Protein domain',
    teaching:
      'A change in a critical, well-established part of a functional domain, such as an enzyme active site, is more likely to disrupt function. Record whether the residue lies in such a region and describe it. OM1 is not counted if OS1 or OS3 already applies, because that would count the same evidence twice.',
    criteria: ['OM1'],
    resources: ['uniprot', 'ucsc'],
  },
  {
    id: '6.7',
    title: 'Literature and functional studies',
    teaching:
      'Well-established in vitro or in vivo functional studies are strong evidence in either direction. Record the overall result, the PMIDs and any multiplexed assay data. If studies disagree, record them as conflicting: neither OS2 nor SBS2 applies.',
    criteria: ['OS2', 'SBS2'],
    resources: ['litvar2', 'mavedb'],
  },
  {
    id: '6.8',
    title: 'Computational predictions',
    teaching:
      'In silico tools give supporting evidence only. Tag each tool as damaging, benign or uncertain. OP1 or SBP1 applies only when all predictions agree, and it is counted once however many tools agree. For synonymous variants, a SpliceAI result with no predicted splicing effect supports SBP2.',
    criteria: ['OP1', 'SBP1', 'SBP2'],
    resources: ['genebe', 'spliceai'],
  },
  {
    id: '6.9',
    title: 'Score and classify',
    teaching:
      'The points from every applied criterion are added together and the total is mapped to a class. Review which criteria were applied, which were met but excluded to avoid double counting, and which were not met. IHC, MSI and TMB are supporting context, not VICC criteria.',
    criteria: [
      'OVS1', 'OS1', 'OS2', 'OS3', 'OM1', 'OM2', 'OM3', 'OM4', 'OP1', 'OP2', 'OP3', 'OP4',
      'SBVS1', 'SBS1', 'SBS2', 'SBP1', 'SBP2',
    ],
    resources: [],
  },
];

/** Short help text shown under specific inputs. */
export const FIELD_HELP = {
  vaf: 'Percentage of reads supporting the variant (0–100).',
  assayLodVaf: 'Lowest VAF your assay is validated to detect, from the assay validation.',
  assayMinDepth: 'Minimum read depth required by your assay validation.',
  assayMinAltReads: 'Minimum number of alt reads required by your assay validation.',
  transcript: 'RefSeq transcript with version, e.g. NM_000251.3 (prefer the MANE Select transcript).',
  pDot: 'HGVS protein change, e.g. p.S676L or p.(Ser676Leu).',
  bonaFideTsg: 'Only used for OVS1, which needs a null variant in a bona fide tumour suppressor gene.',
  maxMaf: 'Highest population allele frequency, as a fraction as gnomAD shows it (e.g. 0.0003). The app shows the percentage.',
  gnomadStatus: 'Choose "extremely rare" only if your SOP definition is met.',
  hotspotCounts: 'Counts from cancerhotspots.org or COSMIC. Enter 0 if the change is not seen.',
  functionalResult: 'Overall result of well-established functional studies.',
  tool: 'Tag the prediction using the thresholds in your SOP.',
  clinvar: 'Context only, never scored.',
  context: 'Supporting context for the report. Never scored.',
} as const;
