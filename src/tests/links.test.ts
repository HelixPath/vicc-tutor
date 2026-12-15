import { buildLink, proteinChange, shortProtein, type ResourceId } from '../engine/links';
import { msh2Fixture } from './fixtures/msh2';
import { emptyCase } from '../engine/emptyCase';

const msh2 = () => {
  const c = msh2Fixture();
  return { variant: c.variant, uniprotAccession: '' };
};
const blank = () => ({ variant: emptyCase().variant, uniprotAccession: '' });

describe('deep links for MSH2 GRCh37 chr2:47703527 C>T', () => {
  it.each<[ResourceId, string]>([
    ['genebe', 'https://genebe.net/variant/hg19/chr2-47703527-C-T'],
    ['gnomad', 'https://gnomad.broadinstitute.org/variant/2-47703527-C-T?dataset=gnomad_r2_1'],
    ['ucsc', 'https://genome.ucsc.edu/cgi-bin/hgTracks?db=hg19&position=chr2:47703527'],
    ['oncokbGene', 'https://www.oncokb.org/gene/MSH2'],
    ['oncokbVariant', 'https://www.oncokb.org/gene/MSH2/S676L'],
    ['clinvar', 'https://www.ncbi.nlm.nih.gov/clinvar/?term=NM_000251.3%3Ac.2027C%3ET'],
    ['clingen', 'https://search.clinicalgenome.org/kb/genes?page=1&size=25&search=MSH2'],
    ['uniprot', 'https://www.uniprot.org/uniprotkb?query=gene_exact:MSH2+AND+organism_id:9606'],
    ['spliceai', 'https://spliceailookup.broadinstitute.org/#variant=chr2-47703527-C-T&hg=37&bc=basic&distance=500&mask=0&ra=0'],
    ['civic', 'https://civicdb.org'],
    ['cancerhotspots', 'https://www.cancerhotspots.org/#/residue/MSH2/S676'],
    ['cosmic', 'https://cancer.sanger.ac.uk/cosmic/gene/analysis?ln=MSH2'],
    ['litvar2', 'https://www.ncbi.nlm.nih.gov/research/litvar2/docsum?text=MSH2%20S676L'],
    ['mavedb', 'https://www.mavedb.org/genes/MSH2'],
  ])('%s', (id, url) => {
    expect(buildLink(id, msh2()).url).toBe(url);
  });

  it('GRCh38 switches dataset and assembly', () => {
    const input = msh2();
    input.variant.genomeBuild = 'GRCh38';
    expect(buildLink('gnomad', input).url).toContain('dataset=gnomad_r4');
    expect(buildLink('genebe', input).url).toContain('/hg38/');
    expect(buildLink('ucsc', input).url).toContain('db=hg38');
    expect(buildLink('spliceai', input).url).toContain('hg=38');
  });

  it('UniProt accession links straight to the entry', () => {
    expect(buildLink('uniprot', { ...msh2(), uniprotAccession: 'P43246' }).url).toBe('https://www.uniprot.org/uniprotkb/P43246/entry');
  });

  it('chr prefix is normalised', () => {
    const input = msh2();
    input.variant.chrom = 'chr2';
    expect(buildLink('genebe', input).url).toBe('https://genebe.net/variant/hg19/chr2-47703527-C-T');
  });
});

describe('fallbacks when the variant is incomplete', () => {
  it.each<ResourceId>(['genebe', 'gnomad', 'ucsc', 'oncokbGene', 'oncokbVariant', 'clinvar', 'clingen', 'uniprot', 'spliceai'])(
    '%s falls back to a non-specific page',
    (id) => {
      const l = buildLink(id, blank());
      expect(l.specific).toBe(false);
      expect(l.url).toMatch(/^https:\/\//);
    },
  );

  it('OncoKB variant without p. falls back to the gene page', () => {
    const input = msh2();
    input.variant.pDot = '';
    expect(buildLink('oncokbVariant', input)).toEqual({ id: 'oncokbVariant', level: 'gene', specific: false, url: 'https://www.oncokb.org/gene/MSH2' });
  });
});

describe('proteinChange', () => {
  it.each([
    ['p.S676L', 'S676L'],
    ['p.(Ser676Leu)', 'Ser676Leu'],
    ['S676L', 'S676L'],
  ])('%s → %s', (a, b) => expect(proteinChange(a)).toBe(b));
});

describe('gene-level and CIViC links', () => {
  const geneOnly = (pDot = '') => ({ variant: { ...emptyCase().variant, gene: 'msh2', pDot }, uniprotAccession: '' });

  it.each<[ResourceId, string]>([
    ['gnomad', 'https://gnomad.broadinstitute.org/gene/MSH2?dataset=gnomad_r4'],
    ['ucsc', 'https://genome.ucsc.edu/cgi-bin/hgTracks?db=hg38&position=MSH2'],
    ['clinvar', 'https://www.ncbi.nlm.nih.gov/clinvar/?term=MSH2%5Bgene%5D'],
    ['cancerhotspots', 'https://www.cancerhotspots.org/#/gene/MSH2'],
    ['litvar2', 'https://www.ncbi.nlm.nih.gov/research/litvar2/docsum?text=MSH2'],
  ])('gene only: %s', (id, url) => {
    const l = buildLink(id, geneOnly());
    expect(l).toMatchObject({ url, level: 'gene' });
  });

  it('gene + three-letter change becomes one-letter for residue links', () => {
    expect(buildLink('cancerhotspots', geneOnly('p.Ser676Leu')).url).toBe('https://www.cancerhotspots.org/#/residue/MSH2/S676');
    expect(buildLink('oncokbVariant', geneOnly('p.Ser676Leu')).url).toBe('https://www.oncokb.org/gene/MSH2/S676L');
    expect(buildLink('spliceai', geneOnly('p.Ser676Leu')).level).toBe('home');
  });

  it('CIViC uses ids from its API', () => {
    expect(buildLink('civic', { ...geneOnly(), civic: { geneId: 22 } }).url).toBe('https://civicdb.org/features/22');
    expect(buildLink('civic', { ...geneOnly(), civic: { geneId: 22, variantId: 7 } })).toMatchObject({
      url: 'https://civicdb.org/variants/7',
      level: 'variant',
    });
  });

  it('shortProtein', () => {
    expect(shortProtein('p.(Ser676Leu)')).toEqual({ short: 'S676L', residue: 'S676' });
    expect(shortProtein('p.V600E')).toEqual({ short: 'V600E', residue: 'V600' });
    expect(shortProtein('p.Arg248Ter')?.short).toBe('R248*');
    expect(shortProtein('p.Gln1756fs')).toBeNull();
    expect(shortProtein('p.Xyz1Abc')).toBeNull();
  });
});
