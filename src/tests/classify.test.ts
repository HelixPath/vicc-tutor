import { CLASS_BANDS, classify } from '../engine/classify';
import { formatBand, formatMaf, formatPoints } from '../engine/format';
import type { ClassName } from '../engine/types';

describe('classify: every class boundary', () => {
  it.each<[number, ClassName]>([
    [30, 'Oncogenic'],
    [10, 'Oncogenic'],
    [9, 'Likely oncogenic'],
    [6, 'Likely oncogenic'],
    [5, 'VUS'],
    [0, 'VUS'],
    [-1, 'Likely benign'],
    [-6, 'Likely benign'],
    [-7, 'Benign'],
    [-20, 'Benign'],
  ])('total %i → %s', (total, expected) => {
    expect(classify(total).className).toBe(expected);
  });

  it('bands are contiguous over integers -30..30 (each total maps to exactly one band)', () => {
    for (let t = -30; t <= 30; t++) {
      const hits = CLASS_BANDS.filter((b) => (b.min === null || t >= b.min) && (b.max === null || t <= b.max));
      expect(hits).toHaveLength(1);
    }
  });

  it('throws for a non-integer gap value', () => {
    expect(() => classify(5.5)).toThrow();
  });
});

describe('format helpers', () => {
  it.each([
    [8, '+8'],
    [-4, '−4'],
    [0, '0'],
  ])('formatPoints(%i) = %s', (p, s) => expect(formatPoints(p)).toBe(s));

  it('formatMaf', () => {
    expect(formatMaf(0.003)).toBe('0.3%');
    expect(formatMaf(0.05)).toBe('5%');
    expect(formatMaf(0.000012)).toBe('0.0012%');
  });

  it('formatBand', () => {
    expect(formatBand({ min: 6, max: 9 })).toBe('6 to 9');
    expect(formatBand({ min: 10, max: null })).toBe('≥ 10');
    expect(formatBand({ min: null, max: -7 })).toBe('≤ −7');
    expect(formatBand({ min: -6, max: -1 })).toBe('−6 to −1');
    expect(formatBand({ min: null, max: null })).toBe('any');
  });
});
