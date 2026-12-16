// Apply the looked-up variant identity (gene, HGVS, coordinates) to the case, and collect the facts
// used to decide criteria automatically.

import type { CaseEvidence, GenomeBuild } from '../engine/types';
import type { AutoFacts } from '../engine/autoCriteria';
import type { LookupOutcome, VariantIdentity } from './types';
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

/** Facts for the automatic criteria, taken from a finished lookup. */
export function autoFactsFrom(outcome: Pick<LookupOutcome, 'suggestions'>): AutoFacts {
  const facts: AutoFacts = { variantType: null, gnomad: null, hotspot: null, geneRole: null, priors: [] };
  for (const s of outcome.suggestions) {
    const t = s.target;
    if (t.kind === 'variantType') facts.variantType = t.value;
    else if (t.kind === 'gnomad') facts.gnomad = { absent: t.absent, maxMaf: t.maxMaf, version: t.version };
    else if (t.kind === 'hotspotCounts') facts.hotspot = { atResidue: t.atResidue, exact: t.exact };
    else if (t.kind === 'geneRole') facts.geneRole = t.role;
    else if (t.kind === 'priorClassification') {
      const { scope, db, gene, variant, missense, classification, status } = t;
      facts.priors!.push({ scope, db, gene, variant, missense, classification, status, url: s.url });
    }
  }
  return facts;
}
