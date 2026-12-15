// Apply looked-up data to a case. Identity fields are filled straight away; a suggestion only
// changes the case when the resident accepts it, and its source and date are recorded with it.

import type { CaseEvidence, GenomeBuild } from '../engine/types';
import type { Suggestion, VariantIdentity } from './types';
import { buildCoords } from './types';

/** Fill gene, transcript, HGVS and coordinates for the case's genome build. */
export function applyIdentity(draft: CaseEvidence, id: VariantIdentity, typedPDot: string) {
  const v = draft.variant;
  v.gene = id.gene;
  v.transcript = id.transcript;
  v.cDot = id.cDot;
  v.pDot = id.pDot || typedPDot;
  fillCoords(draft, id, v.genomeBuild);
}

export function fillCoords(draft: CaseEvidence, id: VariantIdentity, build: GenomeBuild) {
  const c = buildCoords(id, build);
  const v = draft.variant;
  v.genomeBuild = build;
  v.chrom = c?.chrom ?? '';
  v.pos = c?.pos ?? null;
  v.ref = c?.ref ?? '';
  v.alt = c?.alt ?? '';
}

export function applySuggestion(draft: CaseEvidence, s: Suggestion, fetchedOn: string) {
  const ref = { source: `${s.source} (online lookup${s.url ? `: ${s.url}` : ''})`, searchDate: fetchedOn };
  const t = s.target;
  switch (t.kind) {
    case 'variantType':
      draft.variant.variantType = t.value;
      return;
    case 'gnomad':
      if (t.absent) {
        draft.population.gnomadStatus = 'absent';
        draft.population.maxMaf = null;
      } else {
        draft.population.maxMaf = t.maxMaf;
      }
      draft.population.gnomadVersion = t.version;
      draft.population.ref = ref;
      return;
    case 'toolScore':
      draft.computational.tools[t.tool].score = t.score;
      draft.computational.tools[t.tool].ref = ref;
      return;
    case 'clinvar':
      draft.prior.clinvarGermlinePathogenic = t.germlinePathogenic;
      draft.prior.clinvarNote = t.note;
      return;
    case 'hotspotCounts':
      draft.hotspot.tumoursAtResidue = t.atResidue;
      draft.hotspot.tumoursWithExactChange = t.exact;
      draft.hotspot.hotspotSource = 'cancerhotspots.org';
      draft.hotspot.ref = ref;
      return;
    case 'uniprotAccession':
      draft.domain.uniprotAccession = t.accession;
      return;
    case 'domainDescription':
      draft.domain.domainDescription = t.text;
      draft.domain.ref = ref;
      return;
  }
}
