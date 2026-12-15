// CLINICAL CONTENT — external resources and "What to look for here" tips.
// TODO(clinical-review): tips are drafts until replaced with the SOP section 5 resources table.
// The LitVar2 tips are taken from the SOP as quoted in the project brief.

import type { ResourceId } from '../engine/links';

export interface Resource {
  id: ResourceId;
  name: string;
  tips: string[];
  /** true once checked against SOP section 5. */
  reviewed: boolean;
}

export const RESOURCES: Record<ResourceId, Resource> = {
  genebe: {
    id: 'genebe',
    name: 'GeneBe',
    tips: ['Confirm the page shows the same build, position and alleles you entered.', 'Use it as a summary; record the primary source for each value you take from it.'],
    reviewed: false,
  },
  gnomad: {
    id: 'gnomad',
    name: 'gnomAD',
    tips: ['Check that the dataset matches the genome build.', 'Record the highest population allele frequency and the gnomAD version.'],
    reviewed: false,
  },
  ucsc: {
    id: 'ucsc',
    name: 'UCSC Genome Browser',
    tips: ['Look at the sequence context around the position (repeats, homopolymers).', 'Check which exon and protein domain tracks overlap the position.'],
    reviewed: false,
  },
  oncokbGene: {
    id: 'oncokbGene',
    name: 'OncoKB (gene)',
    tips: ['Note whether the gene is annotated as an oncogene, a tumour suppressor, or both.'],
    reviewed: false,
  },
  oncokbVariant: {
    id: 'oncokbVariant',
    name: 'OncoKB (variant)',
    tips: ['Check whether this exact change, or another change at the same residue, has an oncogenic annotation.'],
    reviewed: false,
  },
  civic: {
    id: 'civic',
    name: 'CIViC',
    tips: ['Search the gene and variant; look for a curated oncogenicity assertion for the same change.'],
    reviewed: false,
  },
  cancerhotspots: {
    id: 'cancerhotspots',
    name: 'cancerhotspots.org',
    tips: ['Record the number of tumours with a change at this residue and with this exact change.'],
    reviewed: false,
  },
  cosmic: {
    id: 'cosmic',
    name: 'COSMIC',
    tips: ['Record the counts at the residue and for the exact change, and note the COSMIC version.'],
    reviewed: false,
  },
  clinvar: {
    id: 'clinvar',
    name: 'ClinVar',
    tips: ['Note germline classifications and their review status as context; they are not somatic oncogenicity calls.'],
    reviewed: false,
  },
  clingen: {
    id: 'clingen',
    name: 'ClinGen',
    tips: ['Check gene–disease validity and dosage sensitivity curations for the gene.'],
    reviewed: false,
  },
  litvar2: {
    id: 'litvar2',
    name: 'LitVar2',
    tips: [
      'Confirm the variant card shows the same change: one rs number can cover several alleles.',
      'Also search the residue alone (e.g., MSH2 S676).',
      'Record PMIDs and the search date.',
      'No hits does not mean no evidence.',
    ],
    reviewed: true,
  },
  mavedb: {
    id: 'mavedb',
    name: 'MaveDB',
    tips: ['Look for a multiplexed functional assay covering this gene and residue; record the score set and its interpretation.'],
    reviewed: false,
  },
  uniprot: {
    id: 'uniprot',
    name: 'UniProt',
    tips: ['Use the "Family & Domains" and "Function" sections to see whether the residue lies in a defined domain or active site.'],
    reviewed: false,
  },
  spliceai: {
    id: 'spliceai',
    name: 'SpliceAI Lookup',
    tips: ['Check the delta scores for acceptor and donor gain or loss near the variant.'],
    reviewed: false,
  },
};
