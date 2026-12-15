// Factory for a blank CaseEvidence. Everything starts "not assessed".

import type { CaseEvidence, Finding, SourceRef, ToolEntry } from './types';

export const emptyRef = (): SourceRef => ({ source: '', searchDate: '' });
export const emptyFinding = (): Finding => ({ value: null, ref: emptyRef(), note: '' });
const emptyTool = (): ToolEntry => ({ prediction: null, score: '', ref: emptyRef() });

export function emptyCase(): CaseEvidence {
  return {
    callQuality: {
      vaf: null,
      depth: null,
      altReads: null,
      assayLodVaf: null,
      assayMinDepth: null,
      assayMinAltReads: null,
      artefactConcern: 'none',
      artefactNote: '',
      ref: emptyRef(),
    },
    variant: {
      genomeBuild: 'GRCh38',
      chrom: '',
      pos: null,
      ref: '',
      alt: '',
      gene: '',
      transcript: '',
      cDot: '',
      pDot: '',
      variantType: null,
      geneRole: null,
      geneRoleRef: emptyRef(),
      bonaFideTsg: emptyFinding(),
    },
    population: { gnomadStatus: null, maxMaf: null, gnomadVersion: '', ref: emptyRef() },
    prior: {
      sameAaChangeOncogenic: emptyFinding(),
      differentMissenseSameResidueOncogenic: emptyFinding(),
      clinvarGermlinePathogenic: false,
      clinvarNote: '',
    },
    hotspot: { tumoursAtResidue: null, tumoursWithExactChange: null, hotspotSource: '', ref: emptyRef() },
    domain: { criticalDomain: null, domainDescription: '', uniprotAccession: '', ref: emptyRef() },
    functional: { functionalResult: null, pmids: '', maveDbNotes: '', ref: emptyRef() },
    computational: {
      tools: { REVEL: emptyTool(), AlphaMissense: emptyTool(), CADD: emptyTool(), SpliceAI: emptyTool() },
    },
    singleCauseGene: emptyFinding(),
    context: { ihc: '', msiStatus: '', tmb: '' },
  };
}
