import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyCase } from '../engine/emptyCase';
import type { CaseEvidence, CriterionCode, GenomeBuild } from '../engine/types';
import { autoCriteria, type AutoDecision } from '../engine/autoCriteria';
import { applyIdentity, autoFactsFrom, fillCoords } from '../lookup/apply';
import { resolveProtein } from '../lookup/resolveProtein';
import { runLookup } from '../lookup/runLookup';
import type { FetchLike, LookupOutcome } from '../lookup/types';

export interface LookupState extends LookupOutcome {
  query: string;
  status: 'idle' | 'running' | 'done';
  /** Local date (yyyy-mm-dd) of the lookup; recorded as the search date of accepted values. */
  fetchedOn: string;
  /** 'resolving' while a gene + protein change is turned into a c. change. */
  stage: 'resolving' | 'sources' | null;
  /** A protein change that several DNA changes can give: the user picks one. */
  choices: { query: string; origin: string }[];
  /** How the c. change was worked out from a protein change (shown as a note). */
  origin: string;
}

export const emptyLookup = (): LookupState => ({
  query: '',
  status: 'idle',
  fetchedOn: '',
  stage: null,
  choices: [],
  origin: '',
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

const autoMet = (auto: Partial<Record<CriterionCode, AutoDecision>>): CriterionCode[] =>
  (Object.keys(auto) as CriterionCode[]).filter((c) => auto[c]!.met);

interface CaseState {
  label: string;
  evidence: CaseEvidence;
  lookup: LookupState;
  setLabel: (label: string) => void;
  /** Apply a change to a copy of the evidence. */
  update: (mutate: (draft: CaseEvidence) => void) => void;
  reset: () => void;
  runLookup: (query: string, f?: FetchLike, origin?: string) => Promise<void>;
  /** Gene + protein change (BRAF V600E): find the c. change on the MANE Select transcript, then look it up. */
  runProteinLookup: (gene: string, pDot: string, f?: FetchLike) => Promise<void>;
  /** Change genome build; refills coordinates from the lookup when one was done. */
  setBuild: (build: GenomeBuild) => void;
  /** Gene (and optional p. change) typed without a transcript: no lookup, gene-level links. */
  setGeneOnly: (gene: string, pDot: string) => void;
  /** Criteria clicked in the score calculator. */
  calcSelected: CriterionCode[];
  /** Criteria decided from the online lookup (the user can still change the selection). */
  calcAuto: Partial<Record<CriterionCode, AutoDecision>>;
  /** Selection back to what the online data decided. */
  resetToAuto: () => void;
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
      calcAuto: {},
      setLabel: (label) => set({ label }),
      update: (mutate) =>
        set((s) => {
          const draft = structuredClone(s.evidence);
          mutate(draft);
          return { evidence: draft };
        }),
      reset: () => set({ evidence: emptyCase(), label: 'Untitled teaching case', lookup: emptyLookup(), calcSelected: [], calcAuto: {} }),
      runLookup: async (query, f, origin = '') => {
        set({ lookup: { ...emptyLookup(), query, status: 'running', stage: 'sources', origin, fetchedOn: localDate() } });
        const outcome = await runLookup(query, f);
        if (origin) outcome.notes.unshift({ step: '6.2', source: 'Ensembl VEP', tone: 'info', text: origin });
        // Ignore a result that arrives after the case was reset or another lookup started.
        if (get().lookup.query !== query || get().lookup.status !== 'running') return;
        set((s) => {
          const evidence = structuredClone(s.evidence);
          if (outcome.identity) {
            const typed = /\bp\.\S+/.exec(query)?.[0] ?? '';
            applyIdentity(evidence, outcome.identity, typed);
          }
          const calcAuto = outcome.identity ? autoCriteria(autoFactsFrom(outcome)) : {};
          return { evidence, lookup: { ...s.lookup, ...outcome, status: 'done' }, calcAuto, calcSelected: autoMet(calcAuto) };
        });
      },
      runProteinLookup: async (gene, pDot, f) => {
        const query = `${gene} ${pDot}`.trim();
        get().setGeneOnly(gene, pDot); // gene-level links while Ensembl works
        set((s) => ({ lookup: { ...s.lookup, status: 'running', stage: 'resolving', fetchedOn: localDate() } }));
        const r = await resolveProtein(gene, pDot, f);
        if (get().lookup.query !== query || get().lookup.status !== 'running') return;
        if (!r.ok) {
          set((s) => ({ lookup: { ...s.lookup, status: 'done', stage: null, error: r.error } }));
          return;
        }
        const origin = (q: string) =>
          `Worked out from ${query}: read on Ensembl's canonical protein (${r.protein}) and named on the MANE Select transcript as ${q}.`;
        if (r.options.length > 1) {
          set((s) => ({
            lookup: {
              ...s.lookup,
              status: 'done',
              stage: null,
              choices: r.options.map((o) => ({
                query: o.query,
                origin: `${origin(o.query)} You chose this one of ${r.options.length} possible DNA changes.`,
              })),
            },
          }));
          return;
        }
        await get().runLookup(r.options[0]!.query, f, origin(r.options[0]!.query));
      },
      setGeneOnly: (gene, pDot) =>
        set((s) => {
          const evidence = structuredClone(s.evidence);
          Object.assign(evidence.variant, {
            gene: gene.toUpperCase(),
            pDot,
            transcript: '',
            cDot: '',
            chrom: '',
            pos: null,
            ref: '',
            alt: '',
          });
          return { evidence, lookup: { ...emptyLookup(), query: `${gene} ${pDot}`.trim() }, calcAuto: {}, calcSelected: [] };
        }),
      toggleCriterion: (code) =>
        set((s) => ({
          calcSelected: s.calcSelected.includes(code) ? s.calcSelected.filter((c) => c !== code) : [...s.calcSelected, code],
        })),
      setCalcSelected: (calcSelected) => set({ calcSelected }),
      resetToAuto: () => set((s) => ({ calcSelected: autoMet(s.calcAuto) })),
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
