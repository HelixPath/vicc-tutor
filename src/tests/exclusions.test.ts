import { EXCLUSION_RULES, RESOLUTION_ORDER } from '../engine/exclusions';
import { CRITERIA } from '../engine/criteria';
import { evaluate, resolveExclusions } from '../engine/evaluate';
import type { CriterionCode } from '../engine/types';
import { DOC, make, setHotspot } from './helpers';

const res = (codes: CriterionCode[]) => resolveExclusions(new Set(codes));

describe('exclusion data integrity', () => {
  it('resolution order lists every criterion exactly once', () => {
    expect([...RESOLUTION_ORDER].sort()).toEqual(CRITERIA.map((c) => c.code).sort());
  });

  it('every "ifAnyApplied" code is resolved before the code it excludes', () => {
    for (const r of EXCLUSION_RULES) {
      for (const by of r.ifAnyApplied) {
        expect(RESOLUTION_ORDER.indexOf(by)).toBeLessThan(RESOLUTION_ORDER.indexOf(r.excluded));
      }
    }
  });

  it('derived rules are flagged', () => {
    const derived = EXCLUSION_RULES.filter((r) => r.derived).map((r) => r.excluded);
    expect(derived.sort()).toEqual(['OP4', 'SBS1']);
  });
});

// Table: [description, met codes, expected applied, expected excluded (code→by)]
describe.each<[string, CriterionCode[], CriterionCode[], Partial<Record<CriterionCode, CriterionCode>>]>([
  // OM1 not used if OS1 or OS3 applies
  ['OM1 excluded by OS1', ['OS1', 'OM1'], ['OS1'], { OM1: 'OS1' }],
  ['OM1 excluded by OS3', ['OS3', 'OM1'], ['OS3'], { OM1: 'OS3' }],
  ['OM1 kept without OS1/OS3', ['OS2', 'OM1'], ['OS2', 'OM1'], {}],
  // OM2 not used if OVS1 applies
  ['OM2 excluded by OVS1', ['OVS1', 'OM2'], ['OVS1'], { OM2: 'OVS1' }],
  ['OM2 kept without OVS1', ['OM2', 'OP4'], ['OM2', 'OP4'], {}],
  // OM3 not used if OM1 or OM4 applies
  ['OM3 excluded by OM1', ['OM1', 'OM3'], ['OM1'], { OM3: 'OM1' }],
  ['OM3 excluded by OM4', ['OM4', 'OM3'], ['OM4'], { OM3: 'OM4' }],
  ['OM3 kept without OM1/OM4', ['OM3', 'OP1'], ['OM3', 'OP1'], {}],
  // OM4 not used if OS1, OS3 or OM1 applies
  ['OM4 excluded by OS1', ['OS1', 'OM4'], ['OS1'], { OM4: 'OS1' }],
  ['OM4 excluded by OS3', ['OS3', 'OM4'], ['OS3'], { OM4: 'OS3' }],
  ['OM4 excluded by OM1', ['OM1', 'OM4'], ['OM1'], { OM4: 'OM1' }],
  ['OM4 kept alone', ['OM4'], ['OM4'], {}],
  // Only one hotspot tier
  ['OM3 excluded by OS3', ['OS3', 'OM3'], ['OS3'], { OM3: 'OS3' }],
  ['OP3 excluded by OS3', ['OS3', 'OP3'], ['OS3'], { OP3: 'OS3' }],
  ['OP3 excluded by OM3', ['OM3', 'OP3'], ['OM3'], { OP3: 'OM3' }],
  ['OP3 kept alone', ['OP3'], ['OP3'], {}],
  // derived: population strongest only
  ['SBS1 excluded by SBVS1', ['SBVS1', 'SBS1'], ['SBVS1'], { SBS1: 'SBVS1' }],
  ['SBS1 kept alone', ['SBS1'], ['SBS1'], {}],
  ['OP4 excluded by SBS1', ['SBS1', 'OP4'], ['SBS1'], { OP4: 'SBS1' }],
  ['OP4 excluded by SBVS1 (SBS1 also excluded)', ['SBVS1', 'SBS1', 'OP4'], ['SBVS1'], { SBS1: 'SBVS1', OP4: 'SBVS1' }],
  ['OP4 kept without SBS1/SBVS1', ['OP4'], ['OP4'], {}],
  // chain: OM1 excluded by OS3 cannot itself exclude OM4 — but OS3 does
  ['excluded criterion does not exclude others', ['OS1', 'OM1', 'OM3'], ['OS1', 'OM3'], { OM1: 'OS1' }],
])('%s', (_d, met, expectedApplied, expectedExcluded) => {
  it('resolves as expected', () => {
    const r = res(met);
    expect([...r.applied].sort()).toEqual([...expectedApplied].sort());
    const ex = Object.fromEntries(r.excluded.map((x) => [x.code, x.by]));
    expect(ex).toEqual(expectedExcluded);
  });
});

describe('exclusions through evaluate()', () => {
  it('OM1 met but excluded by OS3, with teaching reason', () => {
    const r = evaluate(
      make((c) => {
        setHotspot(c, 60, 15);
        c.domain = { criticalDomain: true, domainDescription: 'kinase active site', uniprotAccession: '', ref: { ...DOC } };
      }),
    );
    expect(r.applied.map((a) => a.code)).toEqual(['OS3']);
    const om1 = r.excluded.find((x) => x.code === 'OM1')!;
    expect(om1.excludedBy).toBe('OS3');
    expect(om1.reason).toContain('OM1 (+2) was met but not counted because OS3 already applies');
    expect(om1.reason).toContain('SOP 7.3');
    expect(r.statusByCode.OM1).toBe('excluded');
    expect(r.total).toBe(4);
  });

  it('OM3 excluded by OM4 (OM4 resolved first)', () => {
    const r = evaluate(
      make((c) => {
        setHotspot(c, 20, 12);
        c.prior.differentMissenseSameResidueOncogenic = { value: true, ref: { ...DOC }, note: '' };
      }),
    );
    expect(r.applied.map((a) => a.code)).toEqual(['OM4']);
    expect(r.excluded.map((x) => [x.code, x.excludedBy])).toEqual([['OM3', 'OM4']]);
  });

  it('OM4 excluded by OS1', () => {
    const r = evaluate(
      make((c) => {
        c.prior.sameAaChangeOncogenic = { value: true, ref: { ...DOC }, note: '' };
        c.prior.differentMissenseSameResidueOncogenic = { value: true, ref: { ...DOC }, note: '' };
      }),
    );
    expect(r.excluded.map((x) => x.code)).toEqual(['OM4']);
    expect(r.total).toBe(4);
  });

  it('trace says nothing is excluded when nothing overlaps', () => {
    const r = evaluate(make());
    expect(r.trace.some((t) => t.kind === 'exclusion' && t.text.includes('nothing is excluded'))).toBe(true);
  });
});
