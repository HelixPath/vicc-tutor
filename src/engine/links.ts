// Deep-link builders. Pure functions: they only build URLs, never fetch anything.
//
// Verification (2026-12-14, MSH2 GRCh37 chr2:47703527 C>T):
//  - GeneBe variant page: server-rendered page shows the variant (confirmed).
//  - SpliceAI Lookup: hash format "#variant=chr2-…&hg=37&bc=basic&distance=500&mask=0&ra=0"
//    taken from the site's own example links (confirmed).
//  - UCSC, ClinVar, ClinGen, UniProt REST/search: return the expected page (confirmed).
//  - gnomAD and OncoKB are JavaScript apps that answer 200 for any path, so the variant routes
//    could not be confirmed without a browser.
//    TODO: confirm gnomAD /variant/… and OncoKB /gene/{GENE}/{change} open the right record.

import type { GenomeBuild, VariantInfo } from './types';
import { normalizeChrom } from './validation';

export type ResourceId =
  | 'genebe'
  | 'gnomad'
  | 'ucsc'
  | 'oncokbGene'
  | 'oncokbVariant'
  | 'civic'
  | 'cancerhotspots'
  | 'cosmic'
  | 'clinvar'
  | 'clingen'
  | 'litvar2'
  | 'mavedb'
  | 'uniprot'
  | 'spliceai';

export interface BuiltLink {
  id: ResourceId;
  url: string;
  /** false = fell back to the home/search page because the variant data needed is missing. */
  specific: boolean;
}

export interface LinkInput {
  variant: Pick<VariantInfo, 'genomeBuild' | 'chrom' | 'pos' | 'ref' | 'alt' | 'gene' | 'pDot'>;
  uniprotAccession: string;
}

const ucscDb = (b: GenomeBuild) => (b === 'GRCh37' ? 'hg19' : 'hg38');

function coords(v: LinkInput['variant']): { chr: string; pos: number; ref: string; alt: string } | null {
  const chr = normalizeChrom(v.chrom);
  const ref = v.ref.trim().toUpperCase();
  const alt = v.alt.trim().toUpperCase();
  if (!chr || v.pos === null || !ref || !alt) return null;
  return { chr, pos: v.pos, ref, alt };
}

/** "p.S676L" / "p.(Ser676Leu)" → "S676L" / "Ser676Leu" (OncoKB expects the change without "p."). */
export function proteinChange(pDot: string): string {
  return pDot.trim().replace(/^p\./i, '').replace(/^\((.*)\)$/, '$1');
}

export function buildLink(id: ResourceId, input: LinkInput): BuiltLink {
  const v = input.variant;
  const c = coords(v);
  const gene = encodeURIComponent(v.gene.trim().toUpperCase());
  const enc = encodeURIComponent;

  switch (id) {
    case 'genebe':
      return c
        ? { id, specific: true, url: `https://genebe.net/variant/${ucscDb(v.genomeBuild)}/chr${c.chr}-${c.pos}-${c.ref}-${c.alt}` }
        : { id, specific: false, url: 'https://genebe.net' };
    case 'gnomad': {
      const dataset = v.genomeBuild === 'GRCh37' ? 'gnomad_r2_1' : 'gnomad_r4';
      return c
        ? { id, specific: true, url: `https://gnomad.broadinstitute.org/variant/${c.chr}-${c.pos}-${c.ref}-${c.alt}?dataset=${dataset}` }
        : { id, specific: false, url: 'https://gnomad.broadinstitute.org' };
    }
    case 'ucsc': {
      const chr = normalizeChrom(v.chrom);
      return chr && v.pos !== null
        ? { id, specific: true, url: `https://genome.ucsc.edu/cgi-bin/hgTracks?db=${ucscDb(v.genomeBuild)}&position=chr${chr}:${v.pos}` }
        : { id, specific: false, url: 'https://genome.ucsc.edu' };
    }
    case 'oncokbGene':
      return gene
        ? { id, specific: true, url: `https://www.oncokb.org/gene/${gene}` }
        : { id, specific: false, url: 'https://www.oncokb.org' };
    case 'oncokbVariant': {
      const change = proteinChange(v.pDot);
      if (gene && change) return { id, specific: true, url: `https://www.oncokb.org/gene/${gene}/${enc(change)}` };
      return gene
        ? { id, specific: false, url: `https://www.oncokb.org/gene/${gene}` }
        : { id, specific: false, url: 'https://www.oncokb.org' };
    }
    case 'civic':
      return { id, specific: false, url: 'https://civicdb.org' };
    case 'cancerhotspots':
      return { id, specific: false, url: 'https://www.cancerhotspots.org' };
    case 'cosmic':
      return { id, specific: false, url: 'https://cancer.sanger.ac.uk/cosmic' };
    case 'clinvar':
      return gene
        ? { id, specific: true, url: `https://www.ncbi.nlm.nih.gov/clinvar/?term=${gene}%5Bgene%5D` }
        : { id, specific: false, url: 'https://www.ncbi.nlm.nih.gov/clinvar/' };
    case 'clingen':
      return gene
        ? { id, specific: true, url: `https://search.clinicalgenome.org/kb/genes?page=1&size=25&search=${gene}` }
        : { id, specific: false, url: 'https://search.clinicalgenome.org/kb/genes' };
    case 'litvar2':
      return { id, specific: false, url: 'https://www.ncbi.nlm.nih.gov/research/litvar2/' };
    case 'mavedb':
      return { id, specific: false, url: 'https://www.mavedb.org' };
    case 'uniprot': {
      const acc = input.uniprotAccession.trim();
      if (acc) return { id, specific: true, url: `https://www.uniprot.org/uniprotkb/${enc(acc)}` };
      return gene
        ? { id, specific: true, url: `https://www.uniprot.org/uniprotkb?query=gene_exact:${gene}+AND+organism_id:9606` }
        : { id, specific: false, url: 'https://www.uniprot.org' };
    }
    case 'spliceai': {
      const hg = v.genomeBuild === 'GRCh37' ? '37' : '38';
      return c
        ? {
            id,
            specific: true,
            url: `https://spliceailookup.broadinstitute.org/#variant=chr${c.chr}-${c.pos}-${c.ref}-${c.alt}&hg=${hg}&bc=basic&distance=500&mask=0&ra=0`,
          }
        : { id, specific: false, url: 'https://spliceailookup.broadinstitute.org' };
    }
  }
}
