import { calculate } from '../engine/calculator';
import { CONFLICTING_PAIRS, RESOLUTION_ORDER } from '../engine/exclusions';

describe('calculate', () => {
  it('empty selection is 0 / VUS', () => {
    expect(calculate([])).toMatchObject({ total: 0, applied: [], band: { className: 'VUS' } });
  });

  it('sums points and classifies', () => {
    const r = calculate(['OS3', 'OM1', 'OP4']); // OM1 excluded by OS3
    expect(r.applied.map((a) => a.code)).toEqual(['OS3', 'OP4']);
    expect(r.excluded).toEqual([expect.objectContaining({ code: 'OM1', by: 'OS3' })]);
    expect(r.total).toBe(5);
    expect(r.band.className).toBe('VUS');
  });

  it.each([
    [['OVS1', 'OS1'], 12, 'Oncogenic'],
    [['OS1', 'OM1', 'OP1'], 5, 'VUS'], // OM1 not used with OS1
    [['OS2', 'OM2', 'OP1'], 7, 'Likely oncogenic'],
    [['SBVS1', 'SBS1', 'OP4'], -8, 'Benign'], // SBS1 and OP4 excluded
    [['SBS2', 'SBP1'], -5, 'Likely benign'],
  ] as const)('%j → %d %s', (codes, total, cls) => {
    const r = calculate(codes);
    expect(r.total).toBe(total);
    expect(r.band.className).toBe(cls);
  });

  it('flags contradicting pairs but still counts both', () => {
    const r = calculate(['OP1', 'SBP1']);
    expect(r.conflicts.map((c) => c.a + c.b)).toEqual(['OP1SBP1']);
    expect(r.total).toBe(0);
  });

  it('conflicting pairs use known codes', () => {
    for (const p of CONFLICTING_PAIRS) {
      expect(RESOLUTION_ORDER).toContain(p.a);
      expect(RESOLUTION_ORDER).toContain(p.b);
    }
  });
});
