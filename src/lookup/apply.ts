// Apply the looked-up variant identity (gene, HGVS, coordinates) to the case.

import type { CaseEvidence, GenomeBuild } from '../engine/types';
import type { VariantIdentity } from './types';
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
