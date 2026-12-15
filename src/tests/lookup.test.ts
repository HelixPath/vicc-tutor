// @vitest-environment node
import { emptyCase } from '../engine/emptyCase';
import { applyIdentity, applySuggestion, fillCoords } from '../lookup/apply';
import {
  alphaMissense,
  clinvarTitleMatches,
  describeFeature,
  featuresAt,
  pickTranscript,
  shortHgvsp,
  isGermlinePlp,
  referenceSpan,
  revcomp,
  revelScores,
  spliceAiMax,
  summariseGnomad,
  variantTypeFromTerms,
  vcfFromVep,
  type VepRecord,
} from '../lookup/interpret';
import { parseProteinSubstitution, parseQuery, proteinPosition } from '../lookup/parse';
import { RETRY_DELAYS_MS, runLookup } from '../lookup/runLookup';
import type { Suggestion } from '../lookup/types';
import { mockFetch, msh2Routes } from './fixtures/lookupMocks';

RETRY_DELAYS_MS.splice(0, RETRY_DELAYS_MS.length, 0, 0);

describe('parseQuery', () => {
  it.each([
    ['NM_000251.3 c.2027C>T p.Ser676Leu', { transcript: 'NM_000251.3', cDot: 'c.2027C>T', pDot: 'p.Ser676Leu', gene: '' }],
    ['NM_000251.3:c.2027C>T', { transcript: 'NM_000251.3', cDot: 'c.2027C>T', pDot: '', gene: '' }],
    ['NM_000251.3(MSH2):c.2027C>T (p.Ser676Leu)', { transcript: 'NM_000251.3', cDot: 'c.2027C>T', pDot: 'p.Ser676Leu', gene: 'MSH2' }],
    ['MSH2 NM_000251.3 c.2027C>T p.(Ser676Leu)', { transcript: 'NM_000251.3', cDot: 'c.2027C>T', pDot: 'p.(Ser676Leu)', gene: 'MSH2' }],
    ['  nm_007294.4:c.68_69del  ', { transcript: 'NM_007294.4', cDot: 'c.68_69del', pDot: '', gene: '' }],
  ])('%s', (input, expected) => {
    expect(parseQuery(input)).toEqual({ ok: true, value: expected });
  });

  it.each([[''], ['c.2027C>T'], ['NM_000251 c.2027C>T'], ['NM_000251.3 p.Ser676Leu']])('rejects %j', (input) => {
    expect(parseQuery(input).ok).toBe(false);
  });
});

describe('protein notation', () => {
  it('parses substitutions', () => {
    expect(parseProteinSubstitution('p.Ser676Leu')).toEqual({ refAa: 'S', pos: 676, altAa: 'L', short: 'S676L' });
    expect(parseProteinSubstitution('p.(Ser676Leu)')?.short).toBe('S676L');
    expect(parseProteinSubstitution('p.S676L')?.short).toBe('S676L');
    expect(parseProteinSubstitution('p.Arg248Ter')?.altAa).toBe('*');
    expect(parseProteinSubstitution('NP_000242.1:p.Ser676=')?.short).toBe('S676S');
    expect(parseProteinSubstitution('p.Gln1756ProfsTer74')).toBeNull();
    expect(parseProteinSubstitution('p.Xyz12Leu')).toBeNull();
  });
  it('finds the first residue of any change', () => {
    expect(proteinPosition('p.Gln1756ProfsTer74')).toBe(1756);
    expect(proteinPosition('')).toBeNull();
  });
});

describe('vcfFromVep', () => {
  const rec = (r: Partial<VepRecord>): VepRecord => ({ seq_region_name: '2', start: 100, end: 100, allele_string: 'C/T', strand: 1, ...r });

  it('plus-strand SNV', () => {
    expect(vcfFromVep(rec({}), 'C')).toEqual({ ok: true, coords: { chrom: '2', pos: 100, ref: 'C', alt: 'T' } });
  });
  it('minus-strand SNV is reverse-complemented', () => {
    expect(vcfFromVep(rec({ allele_string: 'C/G', strand: -1 }), 'G')).toEqual({ ok: true, coords: { chrom: '2', pos: 100, ref: 'G', alt: 'C' } });
  });
  it('refuses a reference that does not match the genome', () => {
    expect(vcfFromVep(rec({}), 'A').ok).toBe(false);
    expect(vcfFromVep(rec({ allele_string: 'C/T/G' }), 'C').ok).toBe(false);
  });
  it('deletion gets an anchor base', () => {
    const r = rec({ start: 101, end: 102, allele_string: 'AG/-' });
    expect(referenceSpan(r)).toEqual({ start: 1, end: 102 });
    const g = 'C'.repeat(98) + 'CT' + 'AG'; // positions 1..102
    expect(vcfFromVep(r, g)).toEqual({ ok: true, coords: { chrom: '2', pos: 100, ref: 'TAG', alt: 'T' } });
  });
  it('deletion in a repeat is left-aligned', () => {
    // positions 101..105 = C A A A A; HGVS deletes the last A (105)
    const r = rec({ start: 105, end: 105, allele_string: 'A/-' });
    const g = 'G'.repeat(100) + 'CAAAA';
    expect(vcfFromVep(r, g)).toEqual({ ok: true, coords: { chrom: '2', pos: 101, ref: 'CA', alt: 'C' } });
  });
  it('minus-strand duplication is left-aligned (BRCA1 c.5266dup shape)', () => {
    const r = rec({ seq_region_name: '17', start: 43057064, end: 43057063, allele_string: '-/C', strand: -1 });
    const span = referenceSpan(r);
    expect(span).toEqual({ start: 43056864, end: 43057063 });
    const g = 'A'.repeat(198) + 'TG';
    expect(vcfFromVep(r, g)).toEqual({ ok: true, coords: { chrom: '17', pos: 43057062, ref: 'T', alt: 'TG' } });
  });
  it('gives up when the repeat runs past the fetched window', () => {
    const r = rec({ start: 300, end: 300, allele_string: 'A/-' });
    expect(vcfFromVep(r, 'A'.repeat(201)).ok).toBe(false);
  });
  it('revcomp', () => expect(revcomp('ACGTN')).toBe('NACGT'));
  it('plus-strand insertion, odd inputs', () => {
    expect(vcfFromVep(rec({ start: 101, end: 100, allele_string: '-/T' }), 'G'.repeat(99) + 'C')).toEqual({
      ok: true,
      coords: { chrom: '2', pos: 100, ref: 'C', alt: 'CT' },
    });
    expect(vcfFromVep(rec({ allele_string: '-/-' }), 'A').ok).toBe(false);
    expect(vcfFromVep(rec({ start: 101, end: 101, allele_string: 'A/-' }), 'C'.repeat(100) + 'G').ok).toBe(false);
    expect(vcfFromVep(rec({ start: 101, end: 100, allele_string: '-/T' }), 'G'.repeat(98) + '-C').ok).toBe(true);
    expect(vcfFromVep(rec({ start: 101, end: 100, allele_string: '-/T' }), 'G'.repeat(98) + 'C-').ok).toBe(false);
    expect(vcfFromVep(rec({ seq_region_name: 'chrX' }), '').ok).toBe(false);
  });
});

describe('interpreters', () => {
  it('maps VEP terms to wizard variant types', () => {
    expect(variantTypeFromTerms(['missense_variant'])).toBe('missense');
    expect(variantTypeFromTerms(['stop_gained', 'splice_region_variant'])).toBe('nonsense');
    expect(variantTypeFromTerms(['splice_donor_variant', 'intron_variant'])).toBe('canonical splice');
    expect(variantTypeFromTerms(['inframe_deletion'])).toBe('in-frame indel');
    expect(variantTypeFromTerms(['splice_donor_region_variant', 'intron_variant'])).toBe('other');
  });

  it('summarises gnomAD: highest ancestry group, exome + genome, no sex splits or reference panels', () => {
    const s = summariseGnomad({
      variant_id: 'x',
      exome: { ac: 10, an: 1000, filters: [], populations: [{ id: 'nfe', ac: 8, an: 600 }, { id: 'nfe_XX', ac: 8, an: 10 }, { id: 'afr', ac: 2, an: 400 }] },
      genome: { ac: 2, an: 200, filters: ['AC0'], populations: [{ id: 'afr', ac: 2, an: 100 }, { id: 'hgdp:surui', ac: 2, an: 2 }] },
    });
    expect(s.maxPop).toBe('nfe');
    expect(s.maxPopAf).toBeCloseTo(8 / 600);
    expect(s.overallAf).toBeCloseTo(12 / 1200);
    expect(s.filters).toEqual(['AC0']);
  });

  it('matches ClinVar titles exactly', () => {
    expect(clinvarTitleMatches('NM_000251.3(MSH2):c.2027C>T (p.Ser676Leu)', 'NM_000251.3', 'c.2027C>T')).toBe(true);
    expect(clinvarTitleMatches('NM_000251.2(MSH2):c.2027C>T (p.Ser676Leu)', 'NM_000251.3', 'c.2027C>T')).toBe(true);
    expect(clinvarTitleMatches('NM_000251.3(MSH2):c.2005+22C>T', 'NM_000251.3', 'c.2027C>T')).toBe(false);
    expect(clinvarTitleMatches('NM_000251.3(MSH2):c.2027C>TT', 'NM_000251.3', 'c.2027C>T')).toBe(false);
  });

  it('germline P/LP only for pathogenic classes', () => {
    expect(isGermlinePlp('Pathogenic/Likely pathogenic')).toBe(true);
    expect(isGermlinePlp('Conflicting classifications of pathogenicity')).toBe(false);
    expect(isGermlinePlp(undefined)).toBe(false);
  });

  it('small helpers', () => {
    const r: VepRecord = { seq_region_name: '2', start: 1, end: 1, allele_string: 'C/T' };
    expect(pickTranscript(r, 'NM_1.1')).toBeNull();
    expect(pickTranscript({ ...r, transcript_consequences: [{ transcript_id: 'nm_1.1' }] }, 'NM_1.1')?.exact).toBe(true);
    expect(shortHgvsp(undefined)).toBe('');
    expect(shortHgvsp('p.Ser676%3D')).toBe('p.Ser676=');
    expect(alphaMissense({ transcript_id: 't', am_pathogenicity: 0.5 })).toEqual({ score: 0.5, cls: '' });
    expect(alphaMissense({ transcript_id: 't' })).toBeNull();
    expect(spliceAiMax({ transcript_id: 't', spliceai: { SYMBOL: 'X' } })).toBeNull();
    expect(summariseGnomad({ variant_id: 'x', exome: { ac: 0, an: 0 }, genome: null })).toEqual({ overallAf: 0, maxPopAf: 0, maxPop: '', filters: [] });
    const feat = { type: 'Active site', location: { start: { value: 5 }, end: { value: 5 } } };
    expect(describeFeature(feat)).toBe('Active site (5)');
    expect(featuresAt({ primaryAccession: 'P' }, 5)).toEqual([]);
  });

  it('REVEL and SpliceAI', () => {
    expect(revelScores({ dbnsfp: { revel: { score: [0.954, 0.954] } } })).toEqual([0.954]);
    expect(revelScores({ dbnsfp: { revel: { score: 0.5 } } })).toEqual([0.5]);
    expect(revelScores(null)).toEqual([]);
    expect(spliceAiMax({ transcript_id: 't', spliceai: { DS_AG: 0, DS_AL: 0.01, DS_DG: 0.2, DS_DL: 0 } })?.max).toBe(0.2);
    expect(spliceAiMax({ transcript_id: 't' })).toBeNull();
  });
});

describe('runLookup (mocked APIs)', () => {
  it('resolves MSH2 S676L and builds suggestions', async () => {
    const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Leu', mockFetch(msh2Routes()));
    expect(o.error).toBeNull();
    expect(o.identity).toMatchObject({
      gene: 'MSH2',
      pDot: 'p.Ser676Leu',
      grch38: { chrom: '2', pos: 47476388, ref: 'C', alt: 'T' },
      grch37: { chrom: '2', pos: 47703527, ref: 'C', alt: 'T' },
    });
    const byId = Object.fromEntries(o.suggestions.map((s) => [s.id, s]));
    expect(byId.variantType?.target).toEqual({ kind: 'variantType', value: 'missense' });
    expect(byId['toolScore-REVEL']?.value).toBe('0.954');
    expect(byId['toolScore-AlphaMissense']?.value).toBe('0.9987');
    expect(byId['toolScore-CADD']?.value).toBe('33 (PHRED)');
    expect(byId['toolScore-SpliceAI']?.value).toBe('max Δ 0.01');
    expect(byId.gnomad?.target).toEqual({ kind: 'gnomad', absent: true, maxMaf: null, version: 'v4 (gnomad_r4)' });
    expect(byId.clinvar?.target).toMatchObject({ kind: 'clinvar', germlinePathogenic: true });
    expect(byId.uniprotAccession?.value).toBe('P43246');
    expect(byId.domainDescription?.value).toBe('Residue 676: Binding site (669–676)');
    expect(o.notes.some((n) => n.source === 'cancerhotspots.org' && /not listed/.test(n.text))).toBe(true);
    expect(o.notes.some((n) => n.source === 'gnomAD' && n.tone === 'caution')).toBe(true);
    expect(o.sources).toMatchObject({ 'Ensembl VEP': 'ok', gnomAD: 'not found', ClinVar: 'ok', CIViC: 'not found' });
  });

  it('warns when the typed p. change differs from VEP', async () => {
    const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Pro', mockFetch(msh2Routes()));
    expect(o.notes.some((n) => /You typed p\.Ser676Pro/.test(n.text))).toBe(true);
  });

  it('reports a failed source but carries on', async () => {
    const routes = msh2Routes();
    routes.unshift([/gnomad/, () => new Response('down', { status: 503 })]);
    const o = await runLookup('NM_000251.3 c.2027C>T', mockFetch(routes));
    expect(o.sources.gnomAD).toBe('failed');
    expect(o.sources.ClinVar).toBe('ok');
  });

  it('stops with a message when VEP rejects the HGVS', async () => {
    const f = mockFetch([[/vep/, () => Response.json({ error: 'Unable to parse HGVS notation' }, { status: 400 })]]);
    const o = await runLookup('NM_000251.3 c.2027C>T', f);
    expect(o.error).toMatch(/could not read this variant: Unable to parse/);
    expect(o.identity).toBeNull();
  });

  it('stops with a message when VEP is down', async () => {
    const o = await runLookup('NM_000251.3 c.2027C>T', mockFetch([[/vep/, () => new Response('', { status: 503 })]]));
    expect(o.error).toMatch(/did not answer/);
  });

  it('returns the parse error without calling anything', async () => {
    const f = vi.fn();
    const o = await runLookup('hello', f);
    expect(o.error).toMatch(/No RefSeq transcript/);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('runLookup branches (mocked APIs)', () => {
  const run = (routes: ReturnType<typeof msh2Routes>, q = 'NM_000251.3 c.2027C>T p.Ser676Leu') => runLookup(q, mockFetch(routes));
  const withRoute = (re: RegExp, body: unknown, status = 200) => {
    const r = msh2Routes();
    r.unshift([re, () => (typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }))]);
    return r;
  };

  it('gnomAD found: highest group MAF, exact value kept, filters flagged', async () => {
    const o = await run(
      withRoute(/gnomad/, {
        data: {
          variant: {
            variant_id: '2-47476388-C-T',
            exome: { ac: 3, an: 1000, filters: ['AS_VQSR'], populations: [{ id: 'nfe', ac: 3, an: 700 }] },
            genome: null,
          },
        },
      }),
    );
    const g = o.suggestions.find((s) => s.id === 'gnomad');
    expect(g?.target).toEqual({ kind: 'gnomad', absent: false, maxMaf: 3 / 700, version: 'v4 (gnomad_r4)' });
    expect(g?.value).toMatch(/^0\.00429 \(0\.429%, nfe\)$/);
    expect(o.notes.some((n) => /AS_VQSR/.test(n.text))).toBe(true);
  });

  it('gnomAD error other than not found counts as failed', async () => {
    const o = await run(withRoute(/gnomad/, { errors: [{ message: 'Internal error' }], data: { variant: null } }));
    expect(o.sources.gnomAD).toBe('failed');
  });

  it('hotspot found: counts at residue and exact change', async () => {
    const o = await run(withRoute(/cancerhotspots/, [{ residue: 'S676', tumorCount: 12, transcriptId: 'ENST1', variantAminoAcid: { L: 9, P: 3 } }]));
    expect(o.suggestions.find((s) => s.id === 'hotspotCounts')?.target).toEqual({ kind: 'hotspotCounts', atResidue: 12, exact: 9 });
  });

  it('hotspot with the same number but another amino acid is a numbering caution', async () => {
    const o = await run(withRoute(/cancerhotspots/, [{ residue: 'R676', tumorCount: 12 }]));
    expect(o.notes.some((n) => n.tone === 'caution' && /numbering may differ/.test(n.text))).toBe(true);
  });

  it('UniProt numbering mismatch: no domain suggestion', async () => {
    const o = await run(withRoute(/rest\.uniprot\.org/, { results: [{ primaryAccession: 'P43246', sequence: { value: 'M'.repeat(900) }, features: [] }] }));
    expect(o.suggestions.some((s) => s.id === 'domainDescription')).toBe(false);
    expect(o.notes.some((n) => /has M at position 676/.test(n.text))).toBe(true);
  });

  it('UniProt: no feature at the residue, or no entry', async () => {
    const o = await run(withRoute(/rest\.uniprot\.org/, { results: [{ primaryAccession: 'P43246', features: [] }] }));
    expect(o.notes.some((n) => /no domain, region or site/.test(n.text))).toBe(true);
    const o2 = await run(withRoute(/rest\.uniprot\.org/, { results: [] }));
    expect(o2.sources.UniProt).toBe('not found');
  });

  it('CIViC record and MaveDB empty', async () => {
    const r = withRoute(/civicdb/, { data: { gene: { variants: { nodes: [{ id: 7, name: 'S676L' }, { id: 8, name: 'S676L+X' }] } } } });
    r.unshift([/mavedb/, () => Response.json({ scoreSets: [] })]);
    const o = await run(r);
    expect(o.notes.filter((n) => n.source === 'CIViC').map((n) => n.url)).toEqual(['https://civicdb.org/variants/7']);
    expect(o.sources.MaveDB).toBe('not found');
  });

  it('MaveDB: lists at most five score sets', async () => {
    const sets = Array.from({ length: 7 }, (_, i) => ({ urn: `u${i}`, title: `MSH2 set ${i}` }));
    const o = await run(withRoute(/mavedb/, { scoreSets: sets }));
    expect(o.notes.filter((n) => n.source === 'MaveDB')).toHaveLength(6);
  });

  it('ClinVar: no exact record, or no hits', async () => {
    const o = await run(withRoute(/esummary/, { result: { uids: ['1'], '1': { uid: '1', title: 'NM_000251.3(MSH2):c.1C>T', accession: 'V1' } } }));
    expect(o.sources.ClinVar).toBe('not found');
    const o2 = await run(withRoute(/esearch/, { esearchresult: { idlist: [] } }));
    expect(o2.notes.some((n) => /No ClinVar record/.test(n.text))).toBe(true);
  });

  it('no scores from VEP or MyVariant', async () => {
    const r = withRoute(/^https:\/\/rest\.ensembl\.org\/vep.*AlphaMissense/, [{ seq_region_name: '2', start: 1, end: 1, allele_string: 'C/T', transcript_consequences: [] }]);
    r.unshift([/myvariant/, () => new Response('', { status: 404 })]);
    const o = await run(r);
    expect(o.sources['Ensembl VEP (scores)']).toBe('not found');
    expect(o.sources['MyVariant.info']).toBe('not found');
  });

  it('transcript version VEP does not know exactly, gene typed differently', async () => {
    const o = await run(msh2Routes(), 'MLH1 NM_000251.2:c.2027C>T');
    expect(o.notes.some((n) => /another version of the same transcript/.test(n.text))).toBe(true);
    expect(o.notes.some((n) => /You typed gene MLH1/.test(n.text))).toBe(true);
  });

  it('VEP does not report the transcript at all', async () => {
    const o = await run(msh2Routes(), 'NM_999999.1:c.2027C>T');
    expect(o.error).toMatch(/did not report transcript/);
  });

  it('reference mismatch: no coordinates, dependent sources skipped', async () => {
    const r = withRoute(/^https:\/\/rest\.ensembl\.org\/sequence/, 'G');
    const o = await run(r);
    expect(o.identity?.grch38).toBeNull();
    expect(o.sources.gnomAD).toBe('skipped');
    expect(o.sources['MyVariant.info']).toBe('skipped');
    expect(o.notes.some((n) => /No GRCh38 position filled in/.test(n.text))).toBe(true);
  });

  it('sequence service down: caution note', async () => {
    const o = await run(withRoute(/^https:\/\/rest\.ensembl\.org\/sequence/, 'down', 503));
    expect(o.notes.some((n) => /Could not read the GRCh38 reference/.test(n.text))).toBe(true);
  });

  it('frameshift: residue-based sources that need a substitution are skipped', async () => {
    const fs = [
      {
        seq_region_name: '2',
        start: 47476388,
        end: 47476388,
        strand: 1,
        allele_string: 'C/T',
        transcript_consequences: [{ transcript_id: 'NM_000251.3', gene_symbol: 'MSH2', hgvsp: 'NP_000242.1:p.Ser676fs', consequence_terms: ['frameshift_variant'] }],
      },
    ];
    const r = withRoute(/^https:\/\/rest\.ensembl\.org\/vep(?!.*AlphaMissense)/, fs);
    const o = await run(r, 'NM_000251.3 c.2027C>T');
    expect(o.sources['cancerhotspots.org']).toBe('skipped');
    expect(o.sources.CIViC).toBe('skipped');
    expect(o.suggestions.find((x) => x.id === 'variantType')?.target).toEqual({ kind: 'variantType', value: 'frameshift' });
  });

  it('times out a hanging request and retries', async () => {
    vi.useFakeTimers();
    const f = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.signal) await new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted'))));
      return new Response('');
    });
    const p = runLookup('NM_000251.3 c.2027C>T', f);
    await vi.runAllTimersAsync();
    expect((await p).error).toMatch(/did not answer \(aborted\)/);
    expect(f).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });
});

describe('apply', () => {
  const sug = (target: Suggestion['target']): Suggestion => ({
    id: 'x',
    step: '6.3',
    field: 'f',
    value: 'v',
    source: 'gnomAD',
    url: 'https://example.org',
    target,
    status: 'pending',
  });

  it('fills identity for the case build and switches builds', () => {
    const e = emptyCase();
    const id = {
      gene: 'MSH2',
      transcript: 'NM_000251.3',
      cDot: 'c.2027C>T',
      pDot: 'p.Ser676Leu',
      consequenceTerms: [],
      grch38: { chrom: '2', pos: 47476388, ref: 'C', alt: 'T' },
      grch37: { chrom: '2', pos: 47703527, ref: 'C', alt: 'T' },
    };
    applyIdentity(e, id, '');
    expect(e.variant).toMatchObject({ gene: 'MSH2', genomeBuild: 'GRCh38', pos: 47476388, pDot: 'p.Ser676Leu' });
    fillCoords(e, id, 'GRCh37');
    expect(e.variant).toMatchObject({ genomeBuild: 'GRCh37', pos: 47703527 });
    fillCoords(e, { ...id, grch37: null }, 'GRCh37');
    expect(e.variant.pos).toBeNull();
  });

  it('records source and date with accepted values', () => {
    const e = emptyCase();
    applySuggestion(e, sug({ kind: 'gnomad', absent: false, maxMaf: 0.004, version: 'v4' }), '2026-12-14');
    expect(e.population).toMatchObject({ maxMaf: 0.004, gnomadVersion: 'v4', gnomadStatus: null });
    expect(e.population.ref).toEqual({ source: 'gnomAD (online lookup: https://example.org)', searchDate: '2026-12-14' });
    applySuggestion(e, sug({ kind: 'gnomad', absent: true, maxMaf: null, version: 'v4' }), '2026-12-14');
    expect(e.population.gnomadStatus).toBe('absent');

    applySuggestion(e, sug({ kind: 'toolScore', tool: 'REVEL', score: '0.9' }), '2026-12-14');
    expect(e.computational.tools.REVEL).toMatchObject({ score: '0.9', prediction: null });
    applySuggestion(e, sug({ kind: 'clinvar', germlinePathogenic: true, note: 'P' }), '2026-12-14');
    expect(e.prior).toMatchObject({ clinvarGermlinePathogenic: true, clinvarNote: 'P' });
    applySuggestion(e, sug({ kind: 'hotspotCounts', atResidue: 5, exact: 2 }), '2026-12-14');
    expect(e.hotspot).toMatchObject({ tumoursAtResidue: 5, tumoursWithExactChange: 2, hotspotSource: 'cancerhotspots.org' });
    applySuggestion(e, sug({ kind: 'uniprotAccession', accession: 'P1' }), '2026-12-14');
    applySuggestion(e, sug({ kind: 'domainDescription', text: 'Domain' }), '2026-12-14');
    expect(e.domain).toMatchObject({ uniprotAccession: 'P1', domainDescription: 'Domain', criticalDomain: null });
    applySuggestion(e, sug({ kind: 'variantType', value: 'nonsense' }), '2026-12-14');
    expect(e.variant.variantType).toBe('nonsense');
  });
});
