// evidence → applied / excluded / not-met criteria + explanation trace.
// Pure functions. Clinical content (points, thresholds, rules, wording) comes from data files.

import { fill, T } from '../content/templates';
import { classify } from './classify';
import { CRITERIA, CRITERIA_BY_CODE, HOTSPOT_THRESHOLDS, MAF_THRESHOLDS, NULL_VARIANT_TYPES } from './criteria';
import { EXCLUSION_RULES, RESOLUTION_ORDER } from './exclusions';
import { formatBand, formatMaf, formatPoints } from './format';
import type {
  AppliedCriterion,
  CaseEvidence,
  ComputationalSummary,
  CriterionCode,
  CriterionStatus,
  EvaluationResult,
  EvidenceRef,
  ExcludedCriterion,
  ExclusionRule,
  Finding,
  HotspotBranch,
  HotspotTier,
  NotMetCriterion,
  SourceRef,
  ToolEntry,
  ToolName,
  TraceStep,
  VariantType,
  Warning,
} from './types';
import { GERMLINE_GENES, GERMLINE_VAF_WINDOWS } from './warningRules';

export const OUT_OF_SCOPE_TYPES: readonly VariantType[] = ['copy number change', 'fusion'];

interface Check {
  met: boolean;
  reason: string;
  notApplicable?: boolean;
}

// ---------------------------------------------------------------------------
// Hotspot tier (brief 4.2)
// ---------------------------------------------------------------------------

export function hotspotTier(
  atResidue: number | null,
  exact: number | null,
): { tier: HotspotTier; branch: HotspotBranch; explanation: string } {
  const { residueStrong, exactMin } = HOTSPOT_THRESHOLDS;
  const vars = { residue: atResidue ?? '?', exact: exact ?? '?' };
  if (exact === null) {
    return { tier: null, branch: 'none-missing', explanation: T.hotspot.noneMissing };
  }
  if (exact >= exactMin) {
    if (atResidue === null) {
      return { tier: null, branch: 'none-residue-missing', explanation: fill(T.hotspot.noneResidueMissing, vars) };
    }
    if (atResidue >= residueStrong) {
      return { tier: 'OS3', branch: 'os3', explanation: fill(T.hotspot.os3, vars) };
    }
    return { tier: 'OM3', branch: 'om3', explanation: fill(T.hotspot.om3, vars) };
  }
  if (exact > 0) {
    return { tier: 'OP3', branch: 'op3', explanation: fill(T.hotspot.op3, vars) };
  }
  return { tier: null, branch: 'none-zero', explanation: T.hotspot.noneZero };
}

// ---------------------------------------------------------------------------
// Computational evidence (OP1 / SBP1)
// ---------------------------------------------------------------------------

export function summarizeComputational(tools: Record<ToolName, ToolEntry>): {
  summary: ComputationalSummary;
  explanation: string;
  n: number;
  toolList: string;
} {
  // TODO(clinical-review): blank tools are ignored; any "uncertain" makes the set mixed;
  // SpliceAI counts alongside the missense predictors.
  const entered = (Object.entries(tools) as [ToolName, ToolEntry][]).filter(([, t]) => t.prediction !== null);
  const n = entered.length;
  const toolList = entered.map(([name]) => name).join(', ');
  if (n === 0) return { summary: 'none entered', explanation: T.computational.none, n, toolList };
  if (entered.every(([, t]) => t.prediction === 'damaging')) {
    return { summary: 'all damaging', explanation: fill(T.computational.allDamaging, { n, tools: toolList }), n, toolList };
  }
  if (entered.every(([, t]) => t.prediction === 'benign')) {
    return { summary: 'all benign', explanation: fill(T.computational.allBenign, { n, tools: toolList }), n, toolList };
  }
  // derived rule, confirm with clinical review: "mixed" predictions mean neither OP1 nor SBP1 applies.
  const detail = entered.map(([name, t]) => `${name}: ${t.prediction}`).join('; ');
  return { summary: 'mixed', explanation: fill(T.computational.mixed, { detail }), n, toolList };
}

// ---------------------------------------------------------------------------
// Individual criterion checks
// ---------------------------------------------------------------------------

function findingCheck(f: Finding, what: string, met: string, no: string): Check {
  if (f.value === null) return { met: false, reason: fill(T.common.notRecorded, { what }) };
  return f.value ? { met: true, reason: met } : { met: false, reason: no };
}

function checkCriteria(e: CaseEvidence): Record<CriterionCode, Check> {
  const v = e.variant;
  const type = v.variantType;
  const gene = v.gene.trim() || 'this gene';
  const typeMissing: Check = { met: false, reason: fill(T.common.notRecorded, { what: 'Variant type' }) };

  // OVS1 — derived rule, confirm with clinical review: requires BOTH a null variant type AND a bona fide TSG.
  let OVS1: Check;
  if (type === null) OVS1 = typeMissing;
  else if (!(NULL_VARIANT_TYPES as readonly string[]).includes(type))
    OVS1 = { met: false, notApplicable: true, reason: fill(T.OVS1.notNull, { type }) };
  else if (v.bonaFideTsg.value === true) OVS1 = { met: true, reason: fill(T.OVS1.met, { type: cap(type), gene }) };
  else if (v.bonaFideTsg.value === false) OVS1 = { met: false, reason: fill(T.OVS1.notTsg, { type: cap(type), gene }) };
  else OVS1 = { met: false, reason: fill(T.OVS1.tsgUnknown, { type: cap(type), gene }) };

  // OS1 / OM4 — prior knowledge
  const OS1 = findingCheck(
    e.prior.sameAaChangeOncogenic,
    'Prior classification of the same amino acid change',
    T.OS1.met,
    T.OS1.no,
  );
  // TODO(clinical-review): should OM4 be limited to missense variants?
  const OM4 = findingCheck(
    e.prior.differentMissenseSameResidueOncogenic,
    'Prior classification of other missense changes at this residue',
    T.OM4.met,
    T.OM4.no,
  );

  // OS2 / SBS2 — functional
  const fr = e.functional.functionalResult;
  const fnMissing: Check = { met: false, reason: fill(T.common.notRecorded, { what: 'Functional study result' }) };
  const fnOther: Record<string, Check> = {
    none: { met: false, reason: T.functional.none },
    conflicting: { met: false, reason: T.functional.conflicting },
  };
  const OS2: Check =
    fr === null
      ? fnMissing
      : fr === 'damaging'
        ? { met: true, reason: T.functional.OS2met }
        : fr === 'no damaging effect'
          ? { met: false, reason: T.functional.seeSBS2 }
          : fnOther[fr]!;
  const SBS2: Check =
    fr === null
      ? fnMissing
      : fr === 'no damaging effect'
        ? { met: true, reason: T.functional.SBS2met }
        : fr === 'damaging'
          ? { met: false, reason: T.functional.seeOS2 }
          : fnOther[fr]!;

  // OS3 / OM3 / OP3 — hotspot tier: only one can be met.
  const hs = hotspotTier(e.hotspot.tumoursAtResidue, e.hotspot.tumoursWithExactChange);
  const tierCheck = (code: HotspotTier): Check =>
    hs.tier === code
      ? { met: true, reason: fill(T.hotspot.met, { tier: code ?? '', explanation: hs.explanation }) }
      : hs.tier === null
        ? { met: false, reason: hs.explanation }
        : { met: false, reason: fill(T.hotspot.otherTier, { explanation: hs.explanation }) };

  // OM1 — domain
  const desc = e.domain.domainDescription.trim();
  let OM1: Check;
  if (e.domain.criticalDomain === null)
    OM1 = { met: false, reason: fill(T.common.notRecorded, { what: 'Functional domain assessment' }) };
  else if (e.domain.criticalDomain) OM1 = { met: true, reason: fill(T.OM1.met, { desc: desc ? ` (${desc})` : '' }) };
  else OM1 = { met: false, reason: T.OM1.no };

  // OM2 — in-frame indel in oncogene or TSG, or stop-loss in TSG.
  const role = v.geneRole;
  const roleText = role ?? 'not recorded';
  let OM2: Check;
  if (type === null) OM2 = typeMissing;
  else if (type === 'in-frame indel') {
    // TODO(clinical-review): gene role "both" counts as oncogene and TSG; "unknown" does not qualify.
    OM2 =
      role === 'oncogene' || role === 'TSG' || role === 'both'
        ? { met: true, reason: fill(T.OM2.metIndel, { role }) }
        : { met: false, reason: fill(T.OM2.indelRole, { role: roleText }) };
  } else if (type === 'stop loss') {
    OM2 =
      role === 'TSG' || role === 'both'
        ? { met: true, reason: fill(T.OM2.metStopLoss, { role }) }
        : { met: false, reason: fill(T.OM2.stopLossRole, { role: roleText }) };
  } else OM2 = { met: false, notApplicable: true, reason: fill(T.OM2.notApplicable, { type }) };

  // OP1 / SBP1 — computational (counted once; mutually exclusive by construction).
  const comp = summarizeComputational(e.computational.tools);
  const compVars = { n: comp.n, tools: comp.toolList };
  const OP1: Check =
    comp.summary === 'all damaging'
      ? { met: true, reason: fill(T.computational.OP1met, compVars) }
      : comp.summary === 'all benign'
        ? { met: false, reason: T.computational.seeSBP1 }
        : { met: false, reason: comp.explanation };
  const SBP1: Check =
    comp.summary === 'all benign'
      ? { met: true, reason: fill(T.computational.SBP1met, compVars) }
      : comp.summary === 'all damaging'
        ? { met: false, reason: T.computational.seeOP1 }
        : { met: false, reason: comp.explanation };

  // OP2 — single-cause malignancy gene
  const note = e.singleCauseGene.note.trim();
  const OP2 = findingCheck(
    e.singleCauseGene,
    'Single-cause malignancy gene assessment',
    fill(T.OP2.met, { note: note ? ` (${note})` : '' }),
    T.OP2.no,
  );

  // OP4 / SBS1 / SBVS1 — population
  // TODO(clinical-review): OP4 uses the resident's gnomAD status; no numeric "extremely rare" cut-off given.
  const p = e.population;
  const mafText = p.maxMaf === null ? '' : ` (MAF ${formatMaf(p.maxMaf)})`;
  let OP4: Check;
  if (p.gnomadStatus === null) OP4 = { met: false, reason: fill(T.common.notRecorded, { what: 'gnomAD status' }) };
  else if (p.gnomadStatus === 'present') OP4 = { met: false, reason: fill(T.population.OP4present, { maf: mafText }) };
  else OP4 = { met: true, reason: fill(T.population.OP4met, { status: p.gnomadStatus }) };

  const mafCheck = (threshold: number, metT: string, noT: string): Check => {
    if (p.maxMaf === null) {
      // "absent" from gnomAD implies no frequency to compare.
      if (p.gnomadStatus === 'absent') return { met: false, reason: fill(noT, { maf: '0%' }) };
      return { met: false, reason: fill(T.common.notRecorded, { what: 'Population MAF' }) };
    }
    const maf = formatMaf(p.maxMaf);
    return p.maxMaf > threshold ? { met: true, reason: fill(metT, { maf }) } : { met: false, reason: fill(noT, { maf }) };
  };
  const SBVS1 = mafCheck(MAF_THRESHOLDS.SBVS1, T.population.SBVS1met, T.population.SBVS1no);
  const SBS1 = mafCheck(MAF_THRESHOLDS.SBS1, T.population.SBS1met, T.population.SBS1no);

  // SBP2 — derived rule, confirm with clinical review: synonymous variants only.
  // TODO(clinical-review): "no predicted splicing effect" is read from SpliceAI = benign.
  let SBP2: Check;
  const splice = e.computational.tools.SpliceAI.prediction;
  if (type === null) SBP2 = typeMissing;
  else if (type !== 'synonymous') SBP2 = { met: false, notApplicable: true, reason: fill(T.SBP2.notApplicable, { type }) };
  else if (splice === 'benign') SBP2 = { met: true, reason: T.SBP2.met };
  else if (splice === null) SBP2 = { met: false, reason: T.SBP2.spliceMissing };
  else SBP2 = { met: false, reason: fill(T.SBP2.spliceNotBenign, { prediction: splice }) };

  return {
    OVS1,
    OS1,
    OS2,
    OS3: tierCheck('OS3'),
    OM1,
    OM2,
    OM3: tierCheck('OM3'),
    OM4,
    OP1,
    OP2,
    OP3: tierCheck('OP3'),
    OP4,
    SBVS1,
    SBS1,
    SBS2,
    SBP1,
    SBP2,
  };
}

// ---------------------------------------------------------------------------
// Exclusion resolution
// ---------------------------------------------------------------------------

export interface Resolution {
  applied: CriterionCode[];
  excluded: { code: CriterionCode; by: CriterionCode; rule: ExclusionRule }[];
}

/** Resolve exclusions for a set of met criteria, in RESOLUTION_ORDER. Deterministic. */
export function resolveExclusions(
  met: ReadonlySet<CriterionCode>,
  rules: readonly ExclusionRule[] = EXCLUSION_RULES,
  order: readonly CriterionCode[] = RESOLUTION_ORDER,
): Resolution {
  const applied: CriterionCode[] = [];
  const excluded: Resolution['excluded'] = [];
  for (const code of order) {
    if (!met.has(code)) continue;
    let hit: { by: CriterionCode; rule: ExclusionRule } | null = null;
    for (const rule of rules) {
      if (rule.excluded !== code) continue;
      const by = rule.ifAnyApplied.find((c) => applied.includes(c));
      if (by) {
        hit = { by, rule };
        break;
      }
    }
    if (hit) excluded.push({ code, ...hit });
    else applied.push(code);
  }
  return { applied, excluded };
}

// ---------------------------------------------------------------------------
// Evidence references (for display and SOP 9.1 documentation checks)
// ---------------------------------------------------------------------------

function refsFor(code: CriterionCode, e: CaseEvidence): { label: string; ref: SourceRef }[] {
  const L = T.evidenceLabels;
  const toolRefs = (): { label: string; ref: SourceRef }[] =>
    (Object.entries(e.computational.tools) as [ToolName, ToolEntry][])
      .filter(([, t]) => t.prediction !== null)
      .map(([tool, t]) => ({ label: fill(L.tool, { tool }), ref: t.ref }));
  switch (code) {
    case 'OVS1':
      return [{ label: L.bonaFideTsg, ref: e.variant.bonaFideTsg.ref }];
    case 'OM2':
      return [{ label: L.geneRole, ref: e.variant.geneRoleRef }];
    case 'OS1':
      return [{ label: L.sameAa, ref: e.prior.sameAaChangeOncogenic.ref }];
    case 'OM4':
      return [{ label: L.differentMissense, ref: e.prior.differentMissenseSameResidueOncogenic.ref }];
    case 'OS2':
    case 'SBS2':
      return [{ label: L.functional, ref: e.functional.ref }];
    case 'OS3':
    case 'OM3':
    case 'OP3':
      return [{ label: L.hotspot, ref: e.hotspot.ref }];
    case 'OM1':
      return [{ label: L.domain, ref: e.domain.ref }];
    case 'OP1':
    case 'SBP1':
      return toolRefs();
    case 'SBP2':
      return [{ label: fill(L.tool, { tool: 'SpliceAI' }), ref: e.computational.tools.SpliceAI.ref }];
    case 'OP2':
      return [{ label: L.singleCause, ref: e.singleCauseGene.ref }];
    case 'OP4':
    case 'SBS1':
    case 'SBVS1':
      return [{ label: L.population, ref: e.population.ref }];
  }
}

// ---------------------------------------------------------------------------
// Warnings (never scored)
// ---------------------------------------------------------------------------

function buildWarnings(e: CaseEvidence, applied: AppliedCriterion[], blocked: boolean): Warning[] {
  const w: Warning[] = [];
  const W = T.warnings;
  const cq = e.callQuality;
  const v = e.variant;

  if (blocked) w.push({ code: 'outOfScope', text: fill(W.outOfScope, { type: v.variantType ?? '' }) });

  const gene = v.gene.trim().toUpperCase();
  if (
    cq.vaf !== null &&
    GERMLINE_GENES.includes(gene) &&
    GERMLINE_VAF_WINDOWS.some((win) => cq.vaf! >= win.min && cq.vaf! <= win.max)
  ) {
    w.push({ code: 'germline', text: fill(W.germline, { vaf: cq.vaf, gene }) });
  }
  if (cq.vaf !== null && cq.assayLodVaf !== null && cq.vaf < cq.assayLodVaf)
    w.push({ code: 'lowVaf', text: fill(W.lowVaf, { vaf: cq.vaf, lod: cq.assayLodVaf }) });
  if (cq.depth !== null && cq.assayMinDepth !== null && cq.depth < cq.assayMinDepth)
    w.push({ code: 'lowDepth', text: fill(W.lowDepth, { depth: cq.depth, min: cq.assayMinDepth }) });
  if (cq.altReads !== null && cq.assayMinAltReads !== null && cq.altReads < cq.assayMinAltReads)
    w.push({ code: 'lowAltReads', text: fill(W.lowAltReads, { alt: cq.altReads, min: cq.assayMinAltReads }) });
  if (cq.artefactConcern !== 'none') {
    const note = cq.artefactNote.trim();
    w.push({ code: 'artefact', text: fill(W.artefact, { kind: cq.artefactConcern, note: note ? ` (${note})` : '' }) });
  }

  if (e.prior.clinvarGermlinePathogenic) w.push({ code: 'clinvarGermline', text: W.clinvarGermline });

  const hs = e.hotspot;
  if (hs.tumoursAtResidue !== null && hs.tumoursWithExactChange !== null && hs.tumoursWithExactChange > hs.tumoursAtResidue)
    w.push({ code: 'hotspotCounts', text: fill(W.hotspotCounts, { exact: hs.tumoursWithExactChange, residue: hs.tumoursAtResidue }) });

  if (v.bonaFideTsg.value === true && v.geneRole === 'oncogene') w.push({ code: 'tsgRoleConflict', text: W.tsgRoleConflict });

  if (e.population.gnomadStatus === 'absent' && e.population.maxMaf !== null && e.population.maxMaf > 0)
    w.push({ code: 'gnomadConflict', text: fill(W.gnomadConflict, { maf: formatMaf(e.population.maxMaf) }) });

  for (const a of applied) {
    for (const r of a.evidenceRefs) {
      const noSource = !r.source.trim();
      const noDate = !r.searchDate.trim();
      if (!noSource && !noDate) continue;
      const missing = noSource && noDate ? 'source or search date' : noSource ? 'source' : 'search date';
      w.push({ code: 'missingDocs', text: fill(W.missingDocs, { code: a.code, label: r.label, missing }) });
    }
  }
  return w;
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export function evaluate(e: CaseEvidence): EvaluationResult {
  const type = e.variant.variantType;
  const blocked = type !== null && OUT_OF_SCOPE_TYPES.includes(type);
  const hs = hotspotTier(e.hotspot.tumoursAtResidue, e.hotspot.tumoursWithExactChange);
  const comp = summarizeComputational(e.computational.tools);

  const trace: TraceStep[] = [];
  const push = (s: Omit<TraceStep, 'n'>) => trace.push({ n: trace.length + 1, ...s });

  const statusByCode = {} as Record<CriterionCode, CriterionStatus>;

  if (type === null) push({ kind: 'scope', text: T.trace.scopeMissing });
  else if (blocked) push({ kind: 'scope', text: fill(T.trace.scopeBlocked, { type }) });
  else push({ kind: 'scope', text: fill(T.trace.scopeOk, { type }) });

  if (blocked) {
    const reason = fill(T.common.blocked, { type: type ?? '' });
    const notMet: NotMetCriterion[] = CRITERIA.map((c) => ({ code: c.code, reason, notApplicable: true }));
    for (const c of CRITERIA) statusByCode[c.code] = 'notMet';
    const warnings = buildWarnings(e, [], true);
    for (const w of warnings) push({ kind: 'warning', text: fill(T.trace.warning, { text: w.text }) });
    return {
      scoringBlocked: true,
      applied: [],
      excluded: [],
      notMet,
      total: 0,
      class: null,
      classBand: null,
      warnings,
      trace,
      statusByCode,
      hotspot: hs,
      computational: { summary: comp.summary, explanation: comp.explanation },
    };
  }

  const checks = checkCriteria(e);

  // Criterion-by-criterion narrative, in SOP step order.
  const byStep = [...CRITERIA].sort((a, b) => a.step.localeCompare(b.step));
  for (const c of byStep) {
    const ch = checks[c.code];
    push({
      kind: 'criterion',
      step: c.step,
      code: c.code,
      text: fill(ch.met ? T.trace.criterionMet : T.trace.criterionNotMet, {
        step: c.step,
        code: c.code,
        points: formatPoints(c.points),
        reason: ch.reason,
      }),
    });
  }

  const met = new Set(CRITERIA.filter((c) => checks[c.code].met).map((c) => c.code));
  const resolution = resolveExclusions(met);

  const applied: AppliedCriterion[] = resolution.applied.map((code) => {
    const c = CRITERIA_BY_CODE[code];
    const evidenceRefs: EvidenceRef[] = refsFor(code, e).map((r) => ({
      label: r.label,
      source: r.ref.source,
      searchDate: r.ref.searchDate,
    }));
    statusByCode[code] = 'applied';
    return { code, points: c.points, reason: checks[code].reason, evidenceRefs };
  });

  const excluded: ExcludedCriterion[] = resolution.excluded.map(({ code, by, rule }) => {
    const c = CRITERIA_BY_CODE[code];
    statusByCode[code] = 'excluded';
    const reason = fill(T.excluded, {
      code,
      points: formatPoints(c.points),
      by,
      source: rule.source,
      ruleText: rule.ruleText.replace(/\.$/, ''),
      rationale: rule.rationale,
    });
    return { code, points: c.points, reason, excludedBy: by, rule };
  });

  if (excluded.length === 0) push({ kind: 'exclusion', text: T.trace.noExclusions });
  for (const x of excluded) push({ kind: 'exclusion', code: x.code, text: fill(T.trace.exclusion, { reason: x.reason }) });

  const notMet: NotMetCriterion[] = CRITERIA.filter((c) => !met.has(c.code)).map((c) => {
    statusByCode[c.code] = 'notMet';
    const ch = checks[c.code];
    return { code: c.code, reason: ch.reason, notApplicable: ch.notApplicable === true };
  });

  const total = applied.reduce((s, a) => s + a.points, 0);
  if (applied.length === 0) push({ kind: 'sum', text: T.trace.sumNone });
  else
    push({
      kind: 'sum',
      text: fill(T.trace.sum, {
        parts: applied.map((a) => `${a.code} ${formatPoints(a.points)}`).join(', '),
        total: formatPoints(total),
      }),
    });

  const band = classify(total);
  push({
    kind: 'class',
    text: fill(T.trace.class, { total: formatPoints(total), label: band.label, band: formatBand(band) }),
  });

  const warnings = buildWarnings(e, applied, false);
  for (const w of warnings) push({ kind: 'warning', text: fill(T.trace.warning, { text: w.text }) });

  return {
    scoringBlocked: false,
    applied,
    excluded,
    notMet,
    total,
    class: band.className,
    classBand: { min: band.min, max: band.max },
    warnings,
    trace,
    statusByCode,
    hotspot: hs,
    computational: { summary: comp.summary, explanation: comp.explanation },
  };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
