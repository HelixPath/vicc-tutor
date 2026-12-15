import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyCase } from '../engine/emptyCase';
import { evaluate } from '../engine/evaluate';
import type { CaseEvidence, EvaluationResult } from '../engine/types';

interface CaseState {
  label: string;
  evidence: CaseEvidence;
  stepIndex: number;
  setLabel: (label: string) => void;
  setStep: (index: number) => void;
  /** Apply a change to a copy of the evidence. */
  update: (mutate: (draft: CaseEvidence) => void) => void;
  reset: () => void;
}

// M2: a single working case, autosaved to localStorage. M4 replaces this with a case list.
export const useCaseStore = create<CaseState>()(
  persist(
    (set) => ({
      label: 'Untitled teaching case',
      evidence: emptyCase(),
      stepIndex: 0,
      setLabel: (label) => set({ label }),
      setStep: (stepIndex) => set({ stepIndex }),
      update: (mutate) =>
        set((s) => {
          const draft = structuredClone(s.evidence);
          mutate(draft);
          return { evidence: draft };
        }),
      reset: () => set({ evidence: emptyCase(), stepIndex: 0, label: 'Untitled teaching case' }),
    }),
    { name: 'vicc-tutor.current-case', version: 1 },
  ),
);

export function useEvaluation(): EvaluationResult {
  const evidence = useCaseStore((s) => s.evidence);
  return useMemo(() => evaluate(evidence), [evidence]);
}
