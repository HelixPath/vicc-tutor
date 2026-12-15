import { evaluate } from '../engine/evaluate';
import type { WarningCode } from '../engine/types';
import { isValidAllele, isValidChrom, isValidIsoDate, isValidTranscript, normalizeChrom } from '../engine/validation';
import { msh2Fixture } from './fixtures/msh2';
import { DOC, make, setTools } from './helpers';

const wcodes = (r: ReturnType<typeof evaluate>): WarningCode[] => r.warnings.map((w) => w.code);

describe('germline warning', () => {
  it.each<[string, number, boolean]>([
    ['MSH2', 40, true],
    ['MSH2', 60, true],
    ['MSH2', 50, true],
    ['MSH2', 39.9, false],
    ['MSH2', 60.1, false],
    ['MSH2', 90, true],
    ['brca1', 95, true],
    ['KRAS', 50, false],
  ])('%s at VAF %s%% → %s', (gene, vaf, expected) => {
    const r = evaluate(
      make((c) => {
        c.variant.gene = gene;
        c.callQuality.vaf = vaf;
      }),
    );
    expect(wcodes(r).includes('germline')).toBe(expected);
    if (expected) expect(r.warnings.find((w) => w.code === 'germline')!.text).toContain('SOP 9.3');
  });
});

describe('call quality warnings', () => {
  it('low VAF, depth and alt reads vs assay limits', () => {
    const r = evaluate(
      make((c) => {
        Object.assign(c.callQuality, { vaf: 2, assayLodVaf: 5, depth: 80, assayMinDepth: 100, altReads: 3, assayMinAltReads: 5 });
      }),
    );
    expect(wcodes(r)).toEqual(expect.arrayContaining(['lowVaf', 'lowDepth', 'lowAltReads']));
    expect(r.warnings.find((w) => w.code === 'lowDepth')!.text).toContain('SOP 6.1');
  });

  it('values at or above limits → no warnings', () => {
    const r = evaluate(
      make((c) => {
        Object.assign(c.callQuality, { vaf: 5, assayLodVaf: 5, depth: 100, assayMinDepth: 100, altReads: 5, assayMinAltReads: 5 });
      }),
    );
    expect(wcodes(r)).toEqual([]);
  });

  it('artefact concern with and without note', () => {
    const withNote = evaluate(make((c) => Object.assign(c.callQuality, { artefactConcern: 'homopolymer', artefactNote: 'poly-A' })));
    expect(withNote.warnings[0]!.text).toContain('homopolymer (poly-A)');
    const noNote = evaluate(make((c) => (c.callQuality.artefactConcern = 'repeat')));
    expect(noNote.warnings[0]!.text).toContain('repeat.');
  });
});

describe('documentation warnings (SOP 9.1)', () => {
  it('applied criterion without source or date', () => {
    const r = evaluate(make((c) => (c.prior.sameAaChangeOncogenic = { value: true, ref: { source: '', searchDate: '' }, note: '' })));
    expect(r.warnings.find((w) => w.code === 'missingDocs')!.text).toMatch(/OS1 is applied .* no source or search date/);
  });
  it('missing only search date', () => {
    const r = evaluate(make((c) => (c.prior.sameAaChangeOncogenic = { value: true, ref: { source: 'OncoKB', searchDate: '' }, note: '' })));
    expect(r.warnings.find((w) => w.code === 'missingDocs')!.text).toMatch(/no search date/);
  });
  it('missing only source (per computational tool)', () => {
    const r = evaluate(
      make((c) => {
        setTools(c, { REVEL: 'damaging' });
        c.computational.tools.REVEL.ref = { source: '', searchDate: '2026-01-01' };
      }),
    );
    expect(r.warnings.find((w) => w.code === 'missingDocs')!.text).toMatch(/REVEL prediction" has no source\./);
  });
  it('fully documented → no warning, refs carried into applied', () => {
    const r = evaluate(make((c) => (c.prior.sameAaChangeOncogenic = { value: true, ref: { ...DOC }, note: '' })));
    expect(wcodes(r)).not.toContain('missingDocs');
    expect(r.applied[0]!.evidenceRefs).toEqual([{ label: expect.any(String), ...DOC }]);
  });
  it('not-met criteria do not need documentation', () => {
    expect(wcodes(evaluate(make()))).toEqual([]);
  });
});

describe('ClinVar germline reminder', () => {
  it('adds SOP 6.4 reminder', () => {
    const r = evaluate(make((c) => (c.prior.clinvarGermlinePathogenic = true)));
    expect(r.warnings.find((w) => w.code === 'clinvarGermline')!.text).toContain('SOP 6.4');
    expect(r.total).toBe(0);
  });
});

describe('out of scope variants', () => {
  it.each(['copy number change', 'fusion'] as const)('%s blocks scoring', (t) => {
    const r = evaluate(
      make((c) => {
        c.variant.variantType = t;
        c.prior.sameAaChangeOncogenic = { value: true, ref: { ...DOC }, note: '' };
        c.callQuality.artefactConcern = 'other';
      }),
    );
    expect(r.scoringBlocked).toBe(true);
    expect(r.applied).toEqual([]);
    expect(r.class).toBeNull();
    expect(r.classBand).toBeNull();
    expect(r.notMet).toHaveLength(17);
    expect(r.notMet[0]!.reason).toMatch(/SOP section 2/);
    expect(wcodes(r)).toEqual(['outOfScope', 'artefact']);
    expect(r.trace[0]!.text).toMatch(/Scoring stops here/);
  });
});

describe('MSH2 fixture (placeholder evidence)', () => {
  it('evaluates with placeholder (not assessed) evidence to 0 / VUS', () => {
    const c = msh2Fixture();
    expect(c.variant.transcript).toBe('NM_000251.3');
    expect(isValidTranscript(c.variant.transcript)).toBe(true);
    const r = evaluate(c);
    expect(r.scoringBlocked).toBe(false);
    expect(r.total).toBe(0);
    expect(r.class).toBe('VUS');
    expect(r.applied).toEqual([]);
    expect(r.notMet).toHaveLength(17);
    expect(r.notMet.find((n) => n.code === 'SBP2')!.notApplicable).toBe(true);
  });

  it('germline warning fires for MSH2 when a heterozygous-range VAF is entered', () => {
    const c = msh2Fixture();
    c.callQuality.vaf = 48; // synthetic test value, not curated data
    expect(wcodes(evaluate(c))).toContain('germline');
  });
});

describe('validation helpers', () => {
  it.each([
    ['NM_000251.3', true],
    [' NM_000251.3 ', true],
    ['NM_000251', false],
    ['ENST00000233146.7', false],
    ['nm_000251.3', false],
  ])('transcript %s → %s', (t, ok) => expect(isValidTranscript(t)).toBe(ok));

  it('chromosome', () => {
    expect(isValidChrom('2')).toBe(true);
    expect(isValidChrom('chrX')).toBe(true);
    expect(isValidChrom('23')).toBe(false);
    expect(normalizeChrom('chr2')).toBe('2');
  });

  it('alleles and dates', () => {
    expect(isValidAllele('CT')).toBe(true);
    expect(isValidAllele('C>T')).toBe(false);
    expect(isValidIsoDate('2026-12-14')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('14/12/2026')).toBe(false);
  });
});
