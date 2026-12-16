// Decide the criteria that the SOP's own definitions settle from online data. Anything that needs a
// number the SOP does not give, or a judgement (bona fide TSG, critical domain, prior classification,
// functional studies, computational verdict), is left to the user. Pure function.

import { AUTO_TEXT as T } from '../content/autoText';
import { MAF_THRESHOLDS, NULL_VARIANT_TYPES } from './criteria';
import { hotspotTier } from './evaluate';
import { formatMaf } from './format';
import type { CriterionCode, GeneRole, VariantType } from './types';

export interface AutoFacts {
  variantType: VariantType | null;
  gnomad: { absent: boolean; maxMaf: number | null; version: string } | null;
  /** From cancerhotspots.org when the residue is listed; null when unknown (not listed is not zero). */
  hotspot: { atResidue: number; exact: number } | null;
  geneRole: GeneRole | null;
  /** Earlier oncogenicity classifications of this change or others at the same residue (ClinVar, CIViC). */
  priors?: PriorClassification[];
}

export interface PriorClassification {
  scope: 'same change' | 'same residue';
  db: string;
  gene: string;
  variant: string;
  missense: boolean;
  classification: string;
  status: string;
  url?: string;
}

/** A hint shown on a criterion the user decides; never selects it. */
export interface CriterionHint {
  text: string;
  source: string;
  url?: string;
}

export interface AutoDecision {
  met: boolean;
  reason: string;
  source: string;
}

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

export function autoCriteria(f: AutoFacts): Partial<Record<CriterionCode, AutoDecision>> {
  const out: Partial<Record<CriterionCode, AutoDecision>> = {};
  const set = (code: CriterionCode, met: boolean, reason: string, source: string) => (out[code] = { met, reason, source });

  // Variant type (VEP) — criteria that only exist for certain types.
  const type = f.variantType;
  if (type) {
    const vep = 'Ensembl VEP';
    if (!(NULL_VARIANT_TYPES as readonly string[]).includes(type)) set('OVS1', false, fill(T.notNull, { type }), vep);
    if (type !== 'synonymous') set('SBP2', false, fill(T.notSynonymous, { type }), vep);
    if (type === 'in-frame indel' || type === 'stop loss') {
      const role = f.geneRole;
      const ok = type === 'in-frame indel' ? ['oncogene', 'TSG', 'both'] : ['TSG', 'both'];
      const needs = type === 'in-frame indel' ? 'an oncogene or tumour suppressor' : 'a tumour suppressor';
      if (role && role !== 'unknown') {
        if (ok.includes(role)) set('OM2', true, fill(T.om2Met, { type, role }), 'Ensembl VEP + OncoKB gene list');
        else set('OM2', false, fill(T.om2RoleNo, { type, role, needs }), 'Ensembl VEP + OncoKB gene list');
      }
    } else {
      set('OM2', false, fill(T.notInframeOrStopLoss, { type }), vep);
    }
  }

  // Population frequency (gnomAD) — SOP: SBVS1 > 5 %, SBS1 > 1 %, OP4 absent / extremely rare.
  const g = f.gnomad;
  if (g) {
    const src = `gnomAD ${g.version}`;
    const p5 = formatMaf(MAF_THRESHOLDS.SBVS1);
    const p1 = formatMaf(MAF_THRESHOLDS.SBS1);
    if (g.absent) {
      set('OP4', true, fill(T.gnomadAbsent, { version: g.version }), src);
      set('SBS1', false, fill(T.gnomadAbsentNotCommon, { version: g.version, pct: p1 }), src);
      set('SBVS1', false, fill(T.gnomadAbsentNotCommon, { version: g.version, pct: p5 }), src);
    } else if (g.maxMaf !== null) {
      const maf = formatMaf(g.maxMaf);
      set(
        'SBVS1',
        g.maxMaf > MAF_THRESHOLDS.SBVS1,
        fill(g.maxMaf > MAF_THRESHOLDS.SBVS1 ? T.mafAbove : T.mafNotAbove, { maf, pct: p5 }),
        src,
      );
      set('SBS1', g.maxMaf > MAF_THRESHOLDS.SBS1, fill(g.maxMaf > MAF_THRESHOLDS.SBS1 ? T.mafAbove : T.mafNotAbove, { maf, pct: p1 }), src);
      // "Extremely rare" has no number in the SOP: only decide OP4 when the variant is clearly common.
      if (g.maxMaf > MAF_THRESHOLDS.SBS1) set('OP4', false, fill(T.mafNotRare, { maf }), src);
    }
  }

  // Hotspot tier (cancerhotspots.org counts) — SOP thresholds via hotspotTier().
  const h = f.hotspot;
  if (h) {
    const tier = hotspotTier(h.atResidue, h.exact);
    const base = fill(T.hotspot, { residue: h.atResidue, exact: h.exact, explanation: tier.explanation });
    for (const code of ['OS3', 'OM3', 'OP3'] as const) {
      if (tier.tier === code) set(code, true, base, 'cancerhotspots.org');
      else
        set(code, false, tier.tier ? fill(T.hotspotOther, { tier: tier.tier, code }) : fill(T.hotspotNone, { code }), 'cancerhotspots.org');
    }
  }
  return out;
}

/** OS1 / OM4 hints from earlier classifications. Suggestions only: the user decides (decision 2026-12-15). */
export function suggestedCriteria(f: AutoFacts): Partial<Record<CriterionCode, CriterionHint[]>> {
  const out: Partial<Record<CriterionCode, CriterionHint[]>> = {};
  const add = (code: CriterionCode, h: CriterionHint) => (out[code] ??= []).push(h);
  for (const p of f.priors ?? []) {
    const v = { db: p.db, gene: p.gene, variant: p.variant, classification: p.classification.toLowerCase(), status: p.status };
    if (p.scope === 'same change') add('OS1', { text: fill(T.priorSame, v), source: p.db, url: p.url });
    // OM4 compares missense changes at one residue.
    else if (p.missense && f.variantType === 'missense') add('OM4', { text: fill(T.priorResidue, v), source: p.db, url: p.url });
  }
  return out;
}
