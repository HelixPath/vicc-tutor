import { emptyCase } from '../engine/emptyCase';
import type { CaseEvidence, SourceRef, ToolName, ToolPrediction } from '../engine/types';

/** A documented test reference (synthetic, not real evidence). */
export const DOC: SourceRef = { source: 'test-source', searchDate: '2026-01-01' };

/** Build a synthetic case: start blank, then mutate. */
export function make(mutate: (c: CaseEvidence) => void = () => {}): CaseEvidence {
  const c = emptyCase();
  c.variant.gene = 'GENEX';
  c.variant.variantType = 'missense';
  mutate(c);
  return c;
}

export function setTools(c: CaseEvidence, preds: Partial<Record<ToolName, ToolPrediction>>): void {
  for (const [name, p] of Object.entries(preds) as [ToolName, ToolPrediction][]) {
    c.computational.tools[name] = { prediction: p, score: '', ref: { ...DOC } };
  }
}

export function setHotspot(c: CaseEvidence, atResidue: number | null, exact: number | null): void {
  c.hotspot = { tumoursAtResidue: atResidue, tumoursWithExactChange: exact, hotspotSource: 'cancerhotspots.org', ref: { ...DOC } };
}
