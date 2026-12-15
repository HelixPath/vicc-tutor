import { explain } from '../engine/explain';

const text = (codes: Parameters<typeof explain>[0]) =>
  explain(codes).steps.map((s) => `## ${s.title}\n${s.lines.map((l) => (l.tone ? `[${l.tone}] ` : '') + l.text).join('\n')}`).join('\n');

describe('explain', () => {
  it('nothing selected', () => {
    const e = explain([]);
    expect(e.steps).toHaveLength(1);
    expect(e.steps[0]!.lines[0]!.text).toMatch(/Nothing selected/);
  });

  it('walks through selection, overlaps, sum, band and distance', () => {
    const t = text(['OP4', 'OM1', 'OS3']);
    expect(t).toContain('Order checked: OS3 → OM1 → OP4.');
    expect(t).toContain('[counted] OS3 (+4): counted.');
    expect(t).toMatch(/\[excluded\] OM1 \(\+2\): not counted, because OS3 is already counted\. Rule \(SOP 7\.3\): OM1 is not used if OS1 or OS3 applies\./);
    expect(t).toContain('Oncogenic: +4 +1 = +5');
    expect(t).toContain('Total: +4 +1 = +5');
    expect(t).toContain('+5 falls in the band 0 to 5, so the class is Variant of uncertain significance (VUS).');
    expect(t).toContain('1 more oncogenic point(s) would make it Likely oncogenic (6 to 9).');
    expect(t).toContain('6 more benign point(s) would make it Likely benign (−6 to −1).');
  });

  it('mixed directions and derived rules are labelled', () => {
    const t = text(['SBVS1', 'SBS1', 'OS2']);
    expect(t).toContain('Oncogenic: +4 = +4');
    expect(t).toContain('Benign: −8 = −8');
    expect(t).toContain('Total: −8 +4 = −4');
    expect(t).toMatch(/SBS1 .*awaits clinical review/);
  });

  it('top and bottom classes', () => {
    expect(text(['OVS1', 'OS1'])).toContain('This is already the highest class.');
    expect(text(['SBVS1'])).toContain('This is already the lowest class.');
  });

  it('contradictions are reported as warnings', () => {
    const e = explain(['OS2', 'SBS2']);
    const last = e.steps[e.steps.length - 1]!;
    expect(last.lines.some((l) => l.tone === 'warning' && /OS2 and SBS2 contradict/.test(l.text))).toBe(true);
  });
});
