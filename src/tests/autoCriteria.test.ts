import { autoCriteria, type AutoFacts } from '../engine/autoCriteria';
import { autoFactsFrom } from '../lookup/apply';
import type { Suggestion } from '../lookup/types';

const none: AutoFacts = { variantType: null, gnomad: null, hotspot: null, geneRole: null };
const met = (f: Partial<AutoFacts>) => {
  const a = autoCriteria({ ...none, ...f });
  return Object.fromEntries(Object.entries(a).map(([c, d]) => [c, d!.met]));
};

describe('autoCriteria', () => {
  it('decides nothing without facts', () => expect(autoCriteria(none)).toEqual({}));

  it('variant type rules out criteria for other types', () => {
    expect(met({ variantType: 'missense' })).toEqual({ OVS1: false, SBP2: false, OM2: false });
    expect(met({ variantType: 'frameshift' })).toEqual({ SBP2: false, OM2: false }); // OVS1 needs the user (bona fide TSG)
    expect(met({ variantType: 'synonymous' })).toEqual({ OVS1: false, OM2: false }); // SBP2 needs the user (splicing)
  });

  it.each([
    ['in-frame indel', 'oncogene', true],
    ['in-frame indel', 'TSG', true],
    ['in-frame indel', 'both', true],
    ['stop loss', 'TSG', true],
    ['stop loss', 'oncogene', false],
  ] as const)('OM2: %s in %s → %s', (variantType, geneRole, expected) => {
    expect(met({ variantType, geneRole }).OM2).toBe(expected);
  });

  it('OM2 is left to the user when the gene role is unknown', () => {
    expect(met({ variantType: 'in-frame indel', geneRole: 'unknown' }).OM2).toBeUndefined();
    expect(met({ variantType: 'in-frame indel' }).OM2).toBeUndefined();
  });

  it('gnomAD absent → OP4; frequencies use the SOP cut-offs (strictly above)', () => {
    expect(met({ gnomad: { absent: true, maxMaf: null, version: 'v4' } })).toEqual({ OP4: true, SBS1: false, SBVS1: false });
    expect(met({ gnomad: { absent: false, maxMaf: 0.06, version: 'v4' } })).toEqual({ SBVS1: true, SBS1: true, OP4: false });
    expect(met({ gnomad: { absent: false, maxMaf: 0.05, version: 'v4' } })).toEqual({ SBVS1: false, SBS1: true, OP4: false });
    expect(met({ gnomad: { absent: false, maxMaf: 0.01, version: 'v4' } })).toEqual({ SBVS1: false, SBS1: false }); // OP4: user decides
    expect(met({ gnomad: { absent: false, maxMaf: null, version: 'v4' } })).toEqual({});
  });

  it.each([
    [
      { atResidue: 897, exact: 833 },
      { OS3: true, OM3: false, OP3: false },
    ],
    [
      { atResidue: 20, exact: 12 },
      { OS3: false, OM3: true, OP3: false },
    ],
    [
      { atResidue: 20, exact: 3 },
      { OS3: false, OM3: false, OP3: true },
    ],
    [
      { atResidue: 6, exact: 0 },
      { OS3: false, OM3: false, OP3: false },
    ],
  ])('hotspot %j', (hotspot, expected) => expect(met({ hotspot })).toEqual(expected));

  it('reasons name the data', () => {
    const a = autoCriteria({ ...none, hotspot: { atResidue: 897, exact: 833 } });
    expect(a.OS3?.reason).toMatch(/897 tumours at the residue, 833 with this exact change/);
    expect(a.OS3?.source).toBe('cancerhotspots.org');
  });
});

describe('autoFactsFrom', () => {
  const s = (target: Suggestion['target']): Suggestion => ({
    id: target.kind,
    step: '6.2',
    field: '',
    value: '',
    source: 'gnomAD',
    target,
    status: 'pending',
  });
  it('collects facts from lookup suggestions', () => {
    expect(
      autoFactsFrom({
        suggestions: [
          s({ kind: 'variantType', value: 'missense' }),
          s({ kind: 'gnomad', absent: false, maxMaf: 0.02, version: 'v4' }),
          s({ kind: 'hotspotCounts', atResidue: 5, exact: 2 }),
          s({ kind: 'geneRole', role: 'TSG', oncokbType: 'TSG' }),
          s({ kind: 'uniprotAccession', accession: 'P1' }),
        ],
      }),
    ).toEqual({
      variantType: 'missense',
      gnomad: { absent: false, maxMaf: 0.02, version: 'v4' },
      hotspot: { atResidue: 5, exact: 2 },
      geneRole: 'TSG',
      priors: [],
    });
  });
});
