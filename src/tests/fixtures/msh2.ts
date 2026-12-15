// MSH2 teaching fixture.
// Variant details come from the brief. ALL EVIDENCE BELOW IS PLACEHOLDER — it is deliberately left
// "not assessed" and must be replaced with real curated data by the user / a molecular pathologist.
// Do not treat any value here as real-world evidence for this variant.

import { emptyCase } from '../../engine/emptyCase';
import type { CaseEvidence } from '../../engine/types';

export function msh2Fixture(): CaseEvidence {
  const c = emptyCase();
  c.variant = {
    ...c.variant,
    genomeBuild: 'GRCh37',
    chrom: '2',
    pos: 47703527,
    ref: 'C',
    alt: 'T',
    gene: 'MSH2',
    transcript: 'NM_000251.3',
    cDot: 'c.2027C>T',
    pDot: 'p.S676L',
    variantType: 'missense',
    // PLACEHOLDER: gene role and bona fide TSG status left for curated entry.
    geneRole: null,
  };
  // PLACEHOLDER evidence sections (population, prior knowledge, hotspot, domain, functional,
  // computational, OP2) intentionally remain empty / not assessed.
  return c;
}
