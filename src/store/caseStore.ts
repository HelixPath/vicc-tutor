import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyCase } from '../engine/emptyCase';
import { evaluate } from '../engine/evaluate';
import type { CaseEvidence, CriterionCode, EvaluationResult, GenomeBuild } from '../engine/types';
import { applyIdentity, applySuggestion, fillCoords } from '../lookup/apply';
import { runLookup } from '../lookup/runLookup';
import type { FetchLike, LookupOutcome } from '../lookup/types';

export interface LookupState extends LookupOutcome {
  query: string;
  status: 'idle' | 'running' | 'done';
  /** Local date (yyyy-mm-dd) of the lookup; recorded as the search date of accepted values. */
  fetchedOn: string;
}

export const emptyLookup = (): LookupState => ({
  query: '',
  status: 'idle',
  fetchedOn: '',
  identity: null,
  suggestions: [],
  notes: [],
  sources: {},
  error: null,
});

/** Today as yyyy-mm-dd in local time. */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface CaseState {
  label: string;
  evidence: CaseEvidence;
  stepIndex: number;
  lookup: LookupState;
  setLabel: (label: string) => void;
  setStep: (index: number) => void;
  /** Apply a change to a copy of the evidence. */
  update: (mutate: (draft: CaseEvidence) => void) => void;
  reset: () => void;
  runLookup: (query: string, f?: FetchLike) => Promise<void>;
  acceptSuggestion: (id: string) => void;
  dismissSuggestion: (id: string) => void;
  /** Change genome build; refills coordinates from the lookup when one was done. */
  setBuild: (build: GenomeBuild) => void;
  /** Gene (and optional p. change) typed without a transcript: no lookup, gene-level links. */
  setGeneOnly: (gene: string, pDot: string) => void;
  /** Criteria clicked in the score calculator. */
  calcSelected: CriterionCode[];
  toggleCriterion: (code: CriterionCode) => void;
  setCalcSelected: (codes: CriterionCode[]) => void;
}

// M2: a single working case, autosaved to localStorage. M4 replaces this with a case list.
export const useCaseStore = create<CaseState>()(
  persist(
    (set, get) => ({
      label: 'Untitled teaching case',
      evidence: emptyCase(),
      stepIndex: 0,
      lookup: emptyLookup(),
      calcSelected: [],
      setLabel: (label) => set({ label }),
      setStep: (stepIndex) => set({ stepIndex }),
      update: (mutate) =>
        set((s) => {
          const draft = structuredClone(s.evidence);
          mutate(draft);
          return { evidence: draft };
        }),
      reset: () => set({ evidence: emptyCase(), stepIndex: 0, label: 'Untitled teaching case', lookup: emptyLookup(), calcSelected: [] }),
      runLookup: async (query, f) => {
        set({ lookup: { ...emptyLookup(), query, status: 'running', fetchedOn: localDate() } });
        const outcome = await runLookup(query, f);
        // Ignore a result that arrives after the case was reset or another lookup started.
        if (get().lookup.query !== query || get().lookup.status !== 'running') return;
        set((s) => {
          const evidence = structuredClone(s.evidence);
          if (outcome.identity) {
            const typed = /\bp\.\S+/.exec(query)?.[0] ?? '';
            applyIdentity(evidence, outcome.identity, typed);
          }
          return { evidence, lookup: { ...s.lookup, ...outcome, status: 'done' } };
        });
      },
      acceptSuggestion: (id) =>
        set((s) => {
          const sug = s.lookup.suggestions.find((x) => x.id === id);
          if (!sug) return {};
          const evidence = structuredClone(s.evidence);
          applySuggestion(evidence, sug, s.lookup.fetchedOn);
          const suggestions = s.lookup.suggestions.map((x) => (x.id === id ? { ...x, status: 'accepted' as const } : x));
          return { evidence, lookup: { ...s.lookup, suggestions } };
        }),
      dismissSuggestion: (id) =>
        set((s) => ({
          lookup: { ...s.lookup, suggestions: s.lookup.suggestions.map((x) => (x.id === id ? { ...x, status: 'dismissed' as const } : x)) },
        })),
      setGeneOnly: (gene, pDot) =>
        set((s) => {
          const evidence = structuredClone(s.evidence);
          Object.assign(evidence.variant, { gene: gene.toUpperCase(), pDot, transcript: '', cDot: '', chrom: '', pos: null, ref: '', alt: '' });
          return { evidence, lookup: { ...emptyLookup(), query: `${gene} ${pDot}`.trim() } };
        }),
      toggleCriterion: (code) =>
        set((s) => ({ calcSelected: s.calcSelected.includes(code) ? s.calcSelected.filter((c) => c !== code) : [...s.calcSelected, code] })),
      setCalcSelected: (calcSelected) => set({ calcSelected }),
      setBuild: (build) =>
        set((s) => {
          const evidence = structuredClone(s.evidence);
          const id = s.lookup.identity;
          if (id && evidence.variant.transcript === id.transcript && evidence.variant.cDot === id.cDot) fillCoords(evidence, id, build);
          else evidence.variant.genomeBuild = build;
          return { evidence };
        }),
    }),
    {
      name: 'vicc-tutor.current-case',
      version: 1,
      // A lookup interrupted by closing the page must not stay "running".
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CaseState>;
        const lookup = p.lookup ? { ...emptyLookup(), ...p.lookup } : emptyLookup();
        if (lookup.status === 'running') lookup.status = 'idle';
        return { ...current, ...p, lookup };
      },
    },
  ),
);

export function useEvaluation(): EvaluationResult {
  const evidence = useCaseStore((s) => s.evidence);
  return useMemo(() => evaluate(evidence), [evidence]);
}
