import { suggestedCriteria, type AutoFacts, type PriorClassification } from '../engine/autoCriteria';
import { autoFactsFrom } from '../lookup/apply';
import { clinvarResidueMatch, isOncogenicClass } from '../lookup/interpret';
import { parseProteinSubstitution } from '../lookup/parse';
import { resolveProtein } from '../lookup/resolveProtein';
import { RETRY_DELAYS_MS, runLookup } from '../lookup/runLookup';
import { useCaseStore } from '../store/caseStore';
import { mockFetch, msh2Routes, type Route } from './fixtures/lookupMocks';

RETRY_DELAYS_MS.splice(0, RETRY_DELAYS_MS.length, 0, 0);

// ------------------------------------------------------------------ protein change → c. change

const geneJson = {
  Transcript: [
    { id: 'ENST2', is_canonical: 0, Translation: { id: 'ENSP2' } },
    { id: 'ENST1', is_canonical: 1, Translation: { id: 'ENSP1' } },
  ],
};
const recoder = (...hgvsg: string[]) => [{ T: { hgvsg: [...hgvsg, 'LRG_1:g.5C>T'], input: 'ENSP1:p.S676L' } }, { warnings: ['x'] }];
const vepMane = (hgvsc: string, hgvsp: string, extra: object = {}) => [
  {
    transcript_consequences: [
      { transcript_id: 'NM_999.1', gene_symbol: 'MSH2', hgvsc: 'NM_999.1:c.1A>G', hgvsp: 'NP_1:p.Met1Val' },
      { transcript_id: hgvsc.split(':')[0], gene_symbol: 'MSH2', mane_select: 'ENST1', hgvsc, hgvsp, ...extra },
    ],
  },
];
const proteinRoutes = (over: Route[] = []): Route[] => [
  ...over,
  [/lookup\/symbol/, () => Response.json(geneJson)],
  [/variant_recoder/, () => Response.json(recoder('NC_000002.12:g.47476388C>T'))],
  [/vep\/human\/hgvs\/NC_/, () => Response.json(vepMane('NM_000251.3:c.2027C>T', 'NP_000242.1:p.Ser676Leu'))],
];

describe('resolveProtein', () => {
  it('reads the change on the canonical protein and names it on MANE Select', async () => {
    const calls: string[] = [];
    const routes = mockFetch(proteinRoutes());
    const r = await resolveProtein('msh2', 'p.S676L', (u, i) => (calls.push(u), routes(u, i)));
    expect(r).toEqual({
      ok: true,
      protein: 'ENSP1',
      options: [
        {
          query: 'NM_000251.3 c.2027C>T p.Ser676Leu',
          transcript: 'NM_000251.3',
          cDot: 'c.2027C>T',
          pDot: 'p.Ser676Leu',
          hgvsg: 'NC_000002.12:g.47476388C>T',
        },
      ],
    });
    expect(calls[1]).toContain(encodeURIComponent('ENSP1:p.S676L'));
    expect(calls[2]).toContain('mane=1');
  });

  it('adds p. when missing and lists every DNA change that gives the protein change', async () => {
    const r = await resolveProtein(
      'MSH2',
      'S676L',
      mockFetch(
        proteinRoutes([
          [/variant_recoder/, () => Response.json(recoder('NC_2:g.1C>T', 'NC_2:g.2C>A', 'NC_2:g.1C>T'))],
          [/g\.2C/, () => Response.json(vepMane('NM_000251.3:c.2028C>A', 'NP_1:p.Ser676Leu'))],
        ]),
      ),
    );
    expect(r.ok && r.options.map((o) => o.cDot)).toEqual(['c.2027C>T', 'c.2028C>A']);
  });

  it('drops a change whose MANE Select protein change differs', async () => {
    const r = await resolveProtein(
      'MSH2',
      'p.S676L',
      mockFetch(proteinRoutes([[/vep\/human/, () => Response.json(vepMane('NM_1.1:c.5C>T', 'NP_1:p.Ser680Leu'))]])),
    );
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/could not be placed on the MANE Select transcript/) });
  });

  it('explains each failure', async () => {
    const err = async (over: Route[]) => {
      const r = await resolveProtein('MSH2', 'p.S676L', mockFetch(proteinRoutes(over)));
      return r.ok ? '' : r.error;
    };
    expect(
      await err([[/lookup\/symbol/, () => Response.json({ error: 'No valid lookup found for symbol XYZ' }, { status: 400 })]]),
    ).toMatch(/does not know a human gene called MSH2/);
    expect(await err([[/lookup\/symbol/, () => new Response('', { status: 503 })]])).toMatch(/did not answer \(HTTP 503\)/);
    expect(await err([[/lookup\/symbol/, () => Response.json({ Transcript: [{ id: 'x', is_canonical: 1 }] })]])).toMatch(
      /no canonical protein/,
    );
    expect(await err([[/variant_recoder/, () => Response.json({ error: 'Reference allele mismatch' }, { status: 400 })]])).toMatch(
      /could not read MSH2 p\.S676L on its canonical protein \(ENSP1\): Reference allele mismatch/,
    );
    expect(await err([[/variant_recoder/, () => new Response('', { status: 500 })]])).toMatch(/did not answer/);
    expect(await err([[/variant_recoder/, () => Response.json({})]])).toMatch(/found no DNA change/);
    expect(await err([[/vep\/human/, () => new Response('', { status: 503 })]])).toMatch(/VEP did not answer/);
    expect(await err([[/vep\/human/, () => Response.json([{ transcript_consequences: [] }])]])).toMatch(/could not be placed/);
  });
});

describe('store: gene + protein change', () => {
  beforeEach(() => useCaseStore.getState().reset());

  it('one DNA change: looks it up and notes how it was found', async () => {
    await useCaseStore.getState().runProteinLookup('MSH2', 'p.S676L', mockFetch([...proteinRoutes(), ...msh2Routes()]));
    const { lookup, evidence, calcSelected } = useCaseStore.getState();
    expect(lookup.status).toBe('done');
    expect(lookup.query).toBe('NM_000251.3 c.2027C>T p.Ser676Leu');
    expect(lookup.notes[0]?.text).toMatch(/Worked out from MSH2 p\.S676L: read on Ensembl's canonical protein \(ENSP1\)/);
    expect(evidence.variant).toMatchObject({ gene: 'MSH2', transcript: 'NM_000251.3', cDot: 'c.2027C>T' });
    expect(calcSelected).toEqual(['OP4']);
  });

  it('several DNA changes: offers a choice', async () => {
    const f = mockFetch(
      proteinRoutes([
        [/variant_recoder/, () => Response.json(recoder('NC_2:g.1C>T', 'NC_2:g.2C>A'))],
        [/g\.2C/, () => Response.json(vepMane('NM_000251.3:c.2028C>A', 'NP_1:p.Ser676Leu'))],
      ]),
    );
    await useCaseStore.getState().runProteinLookup('MSH2', 'p.S676L', f);
    const { lookup, evidence } = useCaseStore.getState();
    expect(lookup.status).toBe('done');
    expect(lookup.choices.map((c) => c.query)).toEqual(['NM_000251.3 c.2027C>T p.Ser676Leu', 'NM_000251.3 c.2028C>A p.Ser676Leu']);
    expect(lookup.choices[1]!.origin).toMatch(/You chose this one of 2 possible DNA changes/);
    expect(evidence.variant.gene).toBe('MSH2'); // gene-level links meanwhile
  });

  it('error: kept with gene-level links', async () => {
    await useCaseStore
      .getState()
      .runProteinLookup('MSH2', 'p.S676L', mockFetch(proteinRoutes([[/variant_recoder/, () => Response.json([])]])));
    const { lookup, evidence } = useCaseStore.getState();
    expect(lookup.error).toMatch(/found no DNA change/);
    expect(evidence.variant).toMatchObject({ gene: 'MSH2', pDot: 'p.S676L', transcript: '' });
  });

  it('a result that arrives after a reset is ignored', async () => {
    const p = useCaseStore.getState().runProteinLookup('MSH2', 'p.S676L', mockFetch(proteinRoutes()));
    useCaseStore.getState().reset();
    await p;
    expect(useCaseStore.getState().lookup.status).toBe('idle');
  });
});

// ------------------------------------------------------------------ earlier classifications (OS1 / OM4)

describe('ClinVar residue helpers', () => {
  const sub = parseProteinSubstitution('p.Ser676Leu')!;
  it.each([
    ['NM_000251.3(MSH2):c.2026T>C (p.Ser676Pro)', 'S676P'],
    ['NM_000251.2(MSH2):c.2027C>T (p.Ser676Leu)', 'S676L'],
    ['NM_000251.3(MSH2):c.2030C>T (p.Ser677Leu)', null],
    ['NM_999.1(MSH2):c.2026T>C (p.Ser676Pro)', null],
    ['NM_000251.3(MSH2):c.2005+22C>T', null],
    ['NM_000251.3(MSH2):c.2026_2028del (p.Ser676del)', null],
  ])('%s', (title, out) => expect(clinvarResidueMatch(title, 'NM_000251.3', sub)?.short ?? null).toBe(out));
  it('oncogenic classes', () => {
    expect(isOncogenicClass('Oncogenic')).toBe(true);
    expect(isOncogenicClass(' likely oncogenic ')).toBe(true);
    expect(isOncogenicClass('Uncertain significance')).toBe(false);
    expect(isOncogenicClass(undefined)).toBe(false);
  });
});

describe('runLookup: earlier classifications', () => {
  it('ClinVar and CIViC, same change and same residue', async () => {
    const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Leu', mockFetch(msh2Routes()));
    const priors = o.suggestions.filter((s) => s.target.kind === 'priorClassification').sort((a, b) => a.value.localeCompare(b.value));
    expect(priors.map((s) => [s.source, s.value])).toEqual([
      ['CIViC assertions', 'MSH2 S676L: Oncogenic'],
      ['ClinVar (same residue)', 'MSH2 S676P: Likely oncogenic'],
      ['CIViC assertions', 'MSH2 S676W: Likely oncogenic'],
    ]);
    expect(priors[0]!.target).toMatchObject({ scope: 'same change', db: 'CIViC', status: 'submitted, not yet accepted', ref: 'AID9001' });
    expect(priors[0]!.url).toBe('https://civicdb.org/assertions/9001');
    expect(priors[1]!.url).toBe('https://www.ncbi.nlm.nih.gov/clinvar/variation/999001/');
    expect(o.notes.some((n) => n.source === 'CIViC assertions' && /numbering/.test(n.text))).toBe(true);
    expect(o.sources).toMatchObject({ 'ClinVar (same residue)': 'ok', 'CIViC assertions': 'ok' });
  });

  it('nothing found, bad answers and skipped cases', async () => {
    const routes = msh2Routes();
    routes.unshift(
      [/esearch.*Ser676|esearch.*S676A/, () => Response.json({ esearchresult: { idlist: [] } })],
      [
        /civicdb/,
        (_u, i) =>
          String(i?.body).includes('assertions')
            ? Response.json({ data: { assertions: { nodes: [] } } })
            : Response.json({ data: { gene: null } }),
      ],
    );
    const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Leu', mockFetch(routes));
    expect(o.sources).toMatchObject({ 'ClinVar (same residue)': 'not found', 'CIViC assertions': 'not found' });

    const r2 = msh2Routes();
    r2.unshift([/civicdb/, () => Response.json({ errors: [{ message: 'x' }] })]);
    expect((await runLookup('NM_000251.3 c.2027C>T', mockFetch(r2))).sources['CIViC assertions']).toBe('failed');

    // Frameshift: no single residue change to compare.
    const r3 = msh2Routes();
    r3.unshift([
      /rest\.ensembl\.org\/vep/,
      () =>
        Response.json([
          {
            seq_region_name: '2',
            start: 47476388,
            end: 47476388,
            strand: 1,
            allele_string: 'C/T',
            transcript_consequences: [
              { transcript_id: 'NM_000251.3', gene_symbol: 'MSH2', consequence_terms: ['frameshift_variant'], hgvsp: 'NP_1:p.Ser676fs' },
            ],
          },
        ]),
    ]);
    const o3 = await runLookup('NM_000251.3 c.2027C>T', mockFetch(r3));
    expect(o3.sources).toMatchObject({ 'ClinVar (same residue)': 'skipped', 'CIViC assertions': 'skipped' });
  });

  it('ClinVar residue search with no ids', async () => {
    const routes = msh2Routes();
    routes.unshift([/esearch.*S676A/, () => Response.json({ esearchresult: {} })]);
    const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Leu', mockFetch(routes));
    expect(o.sources['ClinVar (same residue)']).toBe('not found');
  });
});

describe('suggestedCriteria', () => {
  const prior = (p: Partial<PriorClassification>): PriorClassification => ({
    scope: 'same change',
    db: 'ClinVar',
    gene: 'KRAS',
    variant: 'G12C',
    missense: true,
    classification: 'Oncogenic',
    status: 'reviewed',
    url: 'https://x',
    ...p,
  });
  const facts = (priors: PriorClassification[], variantType: AutoFacts['variantType'] = 'missense'): AutoFacts => ({
    variantType,
    gnomad: null,
    hotspot: null,
    geneRole: null,
    priors,
  });

  it('same change → OS1; another missense at the residue → OM4; never anything else', () => {
    const h = suggestedCriteria(facts([prior({}), prior({ scope: 'same residue', variant: 'G12D', db: 'CIViC' })]));
    expect(h.OS1).toEqual([{ text: 'ClinVar classifies KRAS G12C as oncogenic (reviewed).', source: 'ClinVar', url: 'https://x' }]);
    expect(h.OM4?.[0]?.text).toMatch(/^CIViC classifies KRAS G12D, a different change at this residue, as oncogenic/);
    expect(Object.keys(h)).toEqual(['OS1', 'OM4']);
  });

  it('no OM4 for a non-missense change on either side', () => {
    expect(suggestedCriteria(facts([prior({ scope: 'same residue', missense: false })])).OM4).toBeUndefined();
    expect(suggestedCriteria(facts([prior({ scope: 'same residue' })], 'nonsense')).OM4).toBeUndefined();
    expect(suggestedCriteria({ ...facts([]), priors: undefined })).toEqual({});
  });

  it('autoFactsFrom carries priors through', () => {
    const f = autoFactsFrom({
      suggestions: [
        {
          id: 'prior-1',
          step: '6.4',
          field: '',
          value: '',
          source: 'CIViC assertions',
          url: 'https://u',
          status: 'pending',
          target: {
            kind: 'priorClassification',
            scope: 'same residue',
            db: 'CIViC',
            gene: 'KRAS',
            variant: 'G12D',
            missense: true,
            classification: 'Oncogenic',
            status: 'accepted',
            ref: 'AID1',
          },
        },
      ],
    });
    expect(f.priors).toEqual([
      {
        scope: 'same residue',
        db: 'CIViC',
        gene: 'KRAS',
        variant: 'G12D',
        missense: true,
        classification: 'Oncogenic',
        status: 'accepted',
        url: 'https://u',
      },
    ]);
  });
});
