import { buildLink, proteinChange, type ResourceId } from '../engine/links';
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
    ['clinvar', 'https://www.ncbi.nlm.nih.gov/clinvar/?term=MSH2%5Bgene%5D'],
    ['clingen', 'https://search.clinicalgenome.org/kb/genes?page=1&size=25&search=MSH2'],
    ['uniprot', 'https://www.uniprot.org/uniprotkb?query=gene_exact:MSH2+AND+organism_id:9606'],
    ['spliceai', 'https://spliceailookup.broadinstitute.org/#variant=chr2-47703527-C-T&hg=37&bc=basic&distance=500&mask=0&ra=0'],
    ['civic', 'https://civicdb.org'],
    ['cancerhotspots', 'https://www.cancerhotspots.org'],
    ['cosmic', 'https://cancer.sanger.ac.uk/cosmic'],
    ['litvar2', 'https://www.ncbi.nlm.nih.gov/research/litvar2/'],
    ['mavedb', 'https://www.mavedb.org'],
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
    expect(buildLink('uniprot', { ...msh2(), uniprotAccession: 'P43246' }).url).toBe('https://www.uniprot.org/uniprotkb/P43246');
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
    expect(buildLink('oncokbVariant', input)).toEqual({ id: 'oncokbVariant', specific: false, url: 'https://www.oncokb.org/gene/MSH2' });
  });
});

describe('proteinChange', () => {
  it.each([
    ['p.S676L', 'S676L'],
    ['p.(Ser676Leu)', 'Ser676Leu'],
    ['S676L', 'S676L'],
  ])('%s → %s', (a, b) => expect(proteinChange(a)).toBe(b));
});
