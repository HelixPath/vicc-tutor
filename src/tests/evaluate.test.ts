import { CRITERIA } from '../engine/criteria';
import { evaluate, hotspotTier, summarizeComputational } from '../engine/evaluate';
import { emptyCase } from '../engine/emptyCase';
import type { CaseEvidence, HotspotBranch, HotspotTier, VariantType } from '../engine/types';
import { DOC, make, setHotspot, setTools } from './helpers';

const codes = (r: ReturnType<typeof evaluate>, k: 'applied' | 'excluded' | 'notMet') => r[k].map((x) => x.code);

describe('hotspot tier branches (4.2)', () => {
  it.each<[number | null, number | null, HotspotTier, HotspotBranch]>([
    [50, 10, 'OS3', 'os3'],
    [49, 10, 'OM3', 'om3'],
    [50, 9, 'OP3', 'op3'],
    [49, 9, 'OP3', 'op3'],
    [200, 150, 'OS3', 'os3'],
    [10, 10, 'OM3', 'om3'],
    [3, 1, 'OP3', 'op3'],
    [null, 5, 'OP3', 'op3'],
    [40, 0, null, 'none-zero'],
    [null, 10, null, 'none-residue-missing'],
    [60, null, null, 'none-missing'],
    [null, null, null, 'none-missing'],
  ])('atResidue=%s exact=%s → %s (%s)', (res, exact, tier, branch) => {
    const h = hotspotTier(res, exact);
    expect(h.tier).toBe(tier);
    expect(h.branch).toBe(branch);
    expect(h.explanation.length).toBeGreaterThan(0);
  });

  it.each<[number, number, string]>([
    [50, 10, 'OS3'],
    [49, 10, 'OM3'],
    [50, 9, 'OP3'],
  ])('evaluate applies only the derived tier (%i/%i → %s)', (res, exact, tier) => {
    const r = evaluate(make((c) => setHotspot(c, res, exact)));
    const hotspotApplied = codes(r, 'applied').filter((c) => ['OS3', 'OM3', 'OP3'].includes(c));
    expect(hotspotApplied).toEqual([tier]);
    expect(r.hotspot.tier).toBe(tier);
    const others = ['OS3', 'OM3', 'OP3'].filter((c) => c !== tier);
    for (const o of others) {
      expect(r.notMet.find((n) => n.code === o)!.reason).toMatch(/Not this tier/);
    }
  });

  it('warns when exact count exceeds residue count', () => {
    const r = evaluate(make((c) => setHotspot(c, 5, 12)));
    expect(r.warnings.map((w) => w.code)).toContain('hotspotCounts');
    expect(r.hotspot.tier).toBe('OM3');
  });
});

describe('population frequency edge cases', () => {
  const pop = (maf: number | null, status: CaseEvidence['population']['gnomadStatus'] = 'present') =>
    evaluate(make((c) => (c.population = { gnomadStatus: status, maxMaf: maf, gnomadVersion: 'v4', ref: { ...DOC } })));

  it('exactly 1% → no SBS1 (strictly greater than)', () => {
    const r = pop(0.01);
    expect(r.statusByCode.SBS1).toBe('notMet');
    expect(r.statusByCode.SBVS1).toBe('notMet');
    expect(r.total).toBe(0);
  });

  it('just above 1% → SBS1', () => {
    const r = pop(0.0101);
    expect(codes(r, 'applied')).toEqual(['SBS1']);
    expect(r.total).toBe(-4);
  });

  it('exactly 5% → SBS1, not SBVS1', () => {
    const r = pop(0.05);
    expect(codes(r, 'applied')).toEqual(['SBS1']);
    expect(r.statusByCode.SBVS1).toBe('notMet');
  });

  it('above 5% → SBVS1 applied, SBS1 excluded (strongest only)', () => {
    const r = pop(0.051);
    expect(codes(r, 'applied')).toEqual(['SBVS1']);
    expect(codes(r, 'excluded')).toEqual(['SBS1']);
    expect(r.total).toBe(-8);
    expect(r.class).toBe('Benign');
  });

  it('OP4 applies when absent; SBS1 reason reports 0%', () => {
    const r = pop(null, 'absent');
    expect(codes(r, 'applied')).toEqual(['OP4']);
    expect(r.notMet.find((n) => n.code === 'SBS1')!.reason).toContain('0%');
  });

  it('OP4 applies for "extremely rare"', () => {
    expect(codes(pop(0.00001, 'extremely rare'), 'applied')).toEqual(['OP4']);
  });

  it('OP4 not met when present, with MAF in the reason', () => {
    const r = pop(0.003);
    expect(r.notMet.find((n) => n.code === 'OP4')!.reason).toContain('0.3%');
  });

  it('OP4 excluded when SBS1 applies (inconsistent entry)', () => {
    const r = pop(0.02, 'extremely rare');
    expect(codes(r, 'excluded')).toEqual(['OP4']);
  });

  it('warns when status is absent but a MAF > 0 is entered', () => {
    expect(pop(0.001, 'absent').warnings.map((w) => w.code)).toContain('gnomadConflict');
  });

  it('nothing recorded → reasons say not recorded', () => {
    const r = evaluate(make());
    expect(r.notMet.find((n) => n.code === 'SBVS1')!.reason).toMatch(/not recorded/);
    expect(r.notMet.find((n) => n.code === 'OP4')!.reason).toMatch(/not recorded/);
  });
});

describe('OVS1', () => {
  const ovs = (type: VariantType, tsg: boolean | null, role: CaseEvidence['variant']['geneRole'] = 'TSG') =>
    evaluate(
      make((c) => {
        c.variant.variantType = type;
        c.variant.geneRole = role;
        c.variant.bonaFideTsg = { value: tsg, ref: { ...DOC }, note: '' };
      }),
    );

  it.each<VariantType>(['nonsense', 'frameshift', 'canonical splice', 'start loss'])('%s in bona fide TSG → applies', (t) => {
    const r = ovs(t, true);
    expect(codes(r, 'applied')).toContain('OVS1');
    expect(r.total).toBe(8);
    expect(r.class).toBe('Likely oncogenic');
  });

  it('nonsense in an oncogene (not a bona fide TSG) → does not apply', () => {
    const r = ovs('nonsense', false, 'oncogene');
    expect(r.statusByCode.OVS1).toBe('notMet');
    expect(r.notMet.find((n) => n.code === 'OVS1')!.reason).toMatch(/not recorded as a bona fide/);
  });

  it('TSG status not assessed → not met, reason says so', () => {
    expect(ovs('frameshift', null).notMet.find((n) => n.code === 'OVS1')!.reason).toMatch(/not recorded yet/);
  });

  it('missense → not applicable', () => {
    const n = ovs('missense', true).notMet.find((x) => x.code === 'OVS1')!;
    expect(n.notApplicable).toBe(true);
    expect(n.reason).toMatch(/Not applicable: variant is missense/);
  });

  it('bona fide TSG flagged but role oncogene → applies with conflict warning', () => {
    const r = ovs('nonsense', true, 'oncogene');
    expect(codes(r, 'applied')).toContain('OVS1');
    expect(r.warnings.map((w) => w.code)).toContain('tsgRoleConflict');
  });
});

describe('OM2', () => {
  const om2 = (type: VariantType, role: CaseEvidence['variant']['geneRole']) =>
    evaluate(
      make((c) => {
        c.variant.variantType = type;
        c.variant.geneRole = role;
        c.variant.geneRoleRef = { ...DOC };
      }),
    ).statusByCode.OM2;

  it.each<[VariantType, CaseEvidence['variant']['geneRole'], string]>([
    ['in-frame indel', 'oncogene', 'applied'],
    ['in-frame indel', 'TSG', 'applied'],
    ['in-frame indel', 'both', 'applied'],
    ['in-frame indel', 'unknown', 'notMet'],
    ['in-frame indel', null, 'notMet'],
    ['stop loss', 'TSG', 'applied'],
    ['stop loss', 'both', 'applied'],
    ['stop loss', 'oncogene', 'notMet'],
    ['missense', 'TSG', 'notMet'],
  ])('%s in %s → %s', (t, role, status) => {
    expect(om2(t, role)).toBe(status);
  });
});

describe('computational predictions (OP1 / SBP1)', () => {
  it('all damaging → OP1 only, counted once', () => {
    const r = evaluate(make((c) => setTools(c, { REVEL: 'damaging', AlphaMissense: 'damaging', CADD: 'damaging' })));
    expect(codes(r, 'applied')).toEqual(['OP1']);
    expect(r.total).toBe(1);
    expect(r.computational.summary).toBe('all damaging');
  });

  it('all benign → SBP1 only', () => {
    const r = evaluate(make((c) => setTools(c, { REVEL: 'benign', CADD: 'benign' })));
    expect(codes(r, 'applied')).toEqual(['SBP1']);
    expect(r.notMet.find((n) => n.code === 'OP1')!.reason).toMatch(/see SBP1/);
  });

  it('mixed damaging/benign → neither', () => {
    const r = evaluate(make((c) => setTools(c, { REVEL: 'damaging', CADD: 'benign' })));
    expect(r.statusByCode.OP1).toBe('notMet');
    expect(r.statusByCode.SBP1).toBe('notMet');
    expect(r.computational.summary).toBe('mixed');
    expect(r.notMet.find((n) => n.code === 'OP1')!.reason).toMatch(/mixed/);
  });

  it('any uncertain → mixed', () => {
    const r = evaluate(make((c) => setTools(c, { REVEL: 'damaging', AlphaMissense: 'uncertain' })));
    expect(r.computational.summary).toBe('mixed');
    expect(r.total).toBe(0);
  });

  it('none entered', () => {
    expect(summarizeComputational(emptyCase().computational.tools).summary).toBe('none entered');
  });

  it('all damaging: SBP1 reason points to OP1', () => {
    const r = evaluate(make((c) => setTools(c, { REVEL: 'damaging' })));
    expect(r.notMet.find((n) => n.code === 'SBP1')!.reason).toMatch(/see OP1/);
  });
});

describe('SBP2', () => {
  const sbp2 = (type: VariantType, splice: 'benign' | 'damaging' | null) =>
    evaluate(
      make((c) => {
        c.variant.variantType = type;
        if (splice) setTools(c, { SpliceAI: splice });
      }),
    );

  it('synonymous + SpliceAI benign → applies (SBP1 also, as all entered tools are benign)', () => {
    const r = sbp2('synonymous', 'benign');
    expect(codes(r, 'applied')).toEqual(['SBP1', 'SBP2']);
  });
  it('synonymous + SpliceAI damaging → not met', () => {
    expect(sbp2('synonymous', 'damaging').notMet.find((n) => n.code === 'SBP2')!.reason).toMatch(/SpliceAI is recorded/);
  });
  it('synonymous + no SpliceAI → not met', () => {
    expect(sbp2('synonymous', null).notMet.find((n) => n.code === 'SBP2')!.reason).toMatch(/not recorded yet/);
  });
  it('missense → not applicable', () => {
    const n = sbp2('missense', 'benign').notMet.find((x) => x.code === 'SBP2')!;
    expect(n.notApplicable).toBe(true);
    expect(n.reason).toMatch(/synonymous variants only/);
  });
});

describe('functional studies (OS2 / SBS2)', () => {
  const fn = (result: CaseEvidence['functional']['functionalResult']) =>
    evaluate(make((c) => (c.functional = { functionalResult: result, pmids: '', maveDbNotes: '', ref: { ...DOC } })));

  it('damaging → OS2', () => expect(codes(fn('damaging'), 'applied')).toEqual(['OS2']));
  it('no damaging effect → SBS2', () => expect(codes(fn('no damaging effect'), 'applied')).toEqual(['SBS2']));
  it('conflicting → neither', () => {
    const r = fn('conflicting');
    expect(r.applied).toEqual([]);
    expect(r.notMet.find((n) => n.code === 'OS2')!.reason).toMatch(/conflict/);
  });
  it('none → neither', () => expect(fn('none').applied).toEqual([]));
  it('not recorded', () => expect(fn(null).notMet.find((n) => n.code === 'SBS2')!.reason).toMatch(/not recorded/));
});

describe('other single criteria', () => {
  it('OP2 with note', () => {
    const r = evaluate(make((c) => (c.singleCauseGene = { value: true, ref: { ...DOC }, note: 'retinoblastoma' })));
    expect(r.applied[0]!.reason).toContain('retinoblastoma');
  });
  it('OP2 false', () => {
    const r = evaluate(make((c) => (c.singleCauseGene = { value: false, ref: { ...DOC }, note: '' })));
    expect(r.statusByCode.OP2).toBe('notMet');
  });
  it('OM1 with and without description; false', () => {
    const d = (crit: boolean | null, desc: string) =>
      evaluate(make((c) => (c.domain = { criticalDomain: crit, domainDescription: desc, uniprotAccession: '', ref: { ...DOC } })));
    expect(d(true, 'ATPase site').applied[0]!.reason).toContain('(ATPase site)');
    expect(d(true, '').applied[0]!.reason).not.toContain('(');
    expect(d(false, '').statusByCode.OM1).toBe('notMet');
    expect(d(null, '').notMet.find((n) => n.code === 'OM1')!.reason).toMatch(/not recorded/);
  });
  it('variant type missing → type-dependent criteria say so', () => {
    const r = evaluate(make((c) => (c.variant.variantType = null)));
    for (const code of ['OVS1', 'OM2', 'SBP2'] as const) {
      expect(r.notMet.find((n) => n.code === code)!.reason).toMatch(/Variant type not recorded/);
    }
    expect(r.trace[0]!.text).toMatch(/not recorded/);
  });
});

describe('result invariants', () => {
  const cases: CaseEvidence[] = [
    emptyCase(),
    make((c) => {
      setHotspot(c, 60, 15);
      c.domain.criticalDomain = true;
      c.prior.differentMissenseSameResidueOncogenic.value = true;
      setTools(c, { REVEL: 'damaging' });
      c.population = { gnomadStatus: 'absent', maxMaf: null, gnomadVersion: '', ref: { ...DOC } };
    }),
    make((c) => {
      c.population = { gnomadStatus: 'present', maxMaf: 0.2, gnomadVersion: '', ref: { ...DOC } };
      c.variant.variantType = 'synonymous';
      setTools(c, { SpliceAI: 'benign' });
    }),
  ];

  it.each(cases.map((c, i) => [i, c] as const))('case %i: every criterion in exactly one bucket', (_i, c) => {
    const r = evaluate(c);
    const all = [...codes(r, 'applied'), ...codes(r, 'excluded'), ...codes(r, 'notMet')];
    expect(all.sort()).toEqual(CRITERIA.map((x) => x.code).sort());
    expect(Object.keys(r.statusByCode).sort()).toEqual(CRITERIA.map((x) => x.code).sort());
    expect(r.total).toBe(r.applied.reduce((s, a) => s + a.points, 0));
    for (const x of [...r.applied, ...r.excluded, ...r.notMet]) expect(x.reason.length).toBeGreaterThan(0);
  });

  it('trace is numbered and ends with sum, class (then warnings)', () => {
    const r = evaluate(cases[1]!);
    r.trace.forEach((t, i) => expect(t.n).toBe(i + 1));
    const kinds = r.trace.map((t) => t.kind);
    expect(kinds[0]).toBe('scope');
    expect(kinds.indexOf('class')).toBe(kinds.indexOf('sum') + 1);
    expect(r.trace.find((t) => t.kind === 'class')!.text).toMatch(/Likely oncogenic band \(6 to 9\)/);
    // OS3 +4, OP1 +1, OP4 +1 = 6 (OM1 and OM4 excluded)
    expect(r.total).toBe(6);
    expect(r.classBand).toEqual({ min: 6, max: 9 });
  });

  it('is deterministic', () => {
    expect(evaluate(cases[1]!)).toEqual(evaluate(cases[1]!));
  });
});
