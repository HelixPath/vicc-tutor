import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyCase } from '../engine/emptyCase';
import type { CaseEvidence, CriterionCode, GenomeBuild } from '../engine/types';
import { applyIdentity, fillCoords } from '../lookup/apply';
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
  lookup: LookupState;
  setLabel: (label: string) => void;
  /** Apply a change to a copy of the evidence. */
  update: (mutate: (draft: CaseEvidence) => void) => void;
  reset: () => void;
  runLookup: (query: string, f?: FetchLike) => Promise<void>;
  /** Change genome build; refills coordinates from the lookup when one was done. */
  setBuild: (build: GenomeBuild) => void;
  /** Gene (and optional p. change) typed without a transcript: no lookup, gene-level links. */
  setGeneOnly: (gene: string, pDot: string) => void;
  /** Criteria clicked in the score calculator. */
  calcSelected: CriterionCode[];
  toggleCriterion: (code: CriterionCode) => void;
  setCalcSelected: (codes: CriterionCode[]) => void;
}

// A single working case (variant, online lookup, calculator selection), autosaved to localStorage.
export const useCaseStore = create<CaseState>()(
  persist(
    (set, get) => ({
      label: 'Untitled teaching case',
      evidence: emptyCase(),
      lookup: emptyLookup(),
      calcSelected: [],
      setLabel: (label) => set({ label }),
      update: (mutate) =>
        set((s) => {
          const draft = structuredClone(s.evidence);
          mutate(draft);
          return { evidence: draft };
        }),
      reset: () => set({ evidence: emptyCase(), label: 'Untitled teaching case', lookup: emptyLookup(), calcSelected: [] }),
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
