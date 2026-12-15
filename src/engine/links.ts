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
// Added 2026-12-15, route patterns read from each site's own JavaScript routes:
//  - cancerhotspots.org #/gene/{GENE} and #/residue/{GENE}/{S676}; MaveDB /genes/{GENE};
//    LitVar2 /docsum?text=…; CIViC /features/{id} and /variants/{id} (ids and link format from the CIViC API).
//  - COSMIC /cosmic/gene/analysis?ln={GENE} (COSMIC asks for a login first).
//  - ClinVar ?term={transcript}:{c.} (HGVS search; opens the record when there is one match).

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

export type LinkLevel = 'variant' | 'gene' | 'home';

export interface BuiltLink {
  id: ResourceId;
  url: string;
  /** What the link opens: the variant itself, the gene, or only the site's home/search page. */
  level: LinkLevel;
  /** false = fell back to the home/search page because the data needed is missing. */
  specific: boolean;
}

export interface LinkInput {
  variant: Pick<VariantInfo, 'genomeBuild' | 'chrom' | 'pos' | 'ref' | 'alt' | 'gene' | 'pDot'> &
    Partial<Pick<VariantInfo, 'transcript' | 'cDot'>>;
  uniprotAccession: string;
  /** CIViC record ids, found through the CIViC API (its pages are addressed by id only). */
  civic?: { geneId?: number; variantId?: number };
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

const AA3: Record<string, string> = {
  Ala: 'A', Arg: 'R', Asn: 'N', Asp: 'D', Cys: 'C', Gln: 'Q', Glu: 'E', Gly: 'G', His: 'H', Ile: 'I',
  Leu: 'L', Lys: 'K', Met: 'M', Phe: 'F', Pro: 'P', Ser: 'S', Thr: 'T', Trp: 'W', Tyr: 'Y', Val: 'V', Ter: '*',
};

/** One-letter form of a simple substitution: "p.Ser676Leu" → { short: "S676L", residue: "S676" }. */
export function shortProtein(pDot: string): { short: string; residue: string } | null {
  const body = proteinChange(pDot);
  const m = /^([A-Z][a-z]{2}|[A-Z])(\d+)([A-Z][a-z]{2}|[A-Z*])$/.exec(body);
  if (!m) return null;
  const one = (x: string) => (x.length === 3 ? AA3[x] : x);
  const r = one(m[1]!);
  const a = one(m[3]!);
  if (!r || !a) return null;
  return { short: `${r}${m[2]}${a}`, residue: `${r}${m[2]}` };
}

const L = (id: ResourceId, url: string, level: LinkLevel): BuiltLink => ({ id, url, level, specific: level !== 'home' });

export function buildLink(id: ResourceId, input: LinkInput): BuiltLink {
  const v = input.variant;
  const c = coords(v);
  const geneRaw = v.gene.trim().toUpperCase();
  const gene = encodeURIComponent(geneRaw);
  const enc = encodeURIComponent;
  const sp = shortProtein(v.pDot);
  const hgvs = v.transcript?.trim() && v.cDot?.trim() ? `${v.transcript.trim()}:${v.cDot.trim()}` : '';

  switch (id) {
    case 'genebe':
      return c ? L(id, `https://genebe.net/variant/${ucscDb(v.genomeBuild)}/chr${c.chr}-${c.pos}-${c.ref}-${c.alt}`, 'variant') : L(id, 'https://genebe.net', 'home');
    case 'gnomad': {
      const dataset = v.genomeBuild === 'GRCh37' ? 'gnomad_r2_1' : 'gnomad_r4';
      if (c) return L(id, `https://gnomad.broadinstitute.org/variant/${c.chr}-${c.pos}-${c.ref}-${c.alt}?dataset=${dataset}`, 'variant');
      return gene ? L(id, `https://gnomad.broadinstitute.org/gene/${gene}?dataset=${dataset}`, 'gene') : L(id, 'https://gnomad.broadinstitute.org', 'home');
    }
    case 'ucsc': {
      const chr = normalizeChrom(v.chrom);
      if (chr && v.pos !== null) return L(id, `https://genome.ucsc.edu/cgi-bin/hgTracks?db=${ucscDb(v.genomeBuild)}&position=chr${chr}:${v.pos}`, 'variant');
      return gene ? L(id, `https://genome.ucsc.edu/cgi-bin/hgTracks?db=${ucscDb(v.genomeBuild)}&position=${gene}`, 'gene') : L(id, 'https://genome.ucsc.edu', 'home');
    }
    case 'oncokbGene':
      return gene ? L(id, `https://www.oncokb.org/gene/${gene}`, 'gene') : L(id, 'https://www.oncokb.org', 'home');
    case 'oncokbVariant': {
      const change = sp?.short ?? proteinChange(v.pDot);
      if (gene && change) return L(id, `https://www.oncokb.org/gene/${gene}/${enc(change)}`, 'variant');
      return gene ? { ...L(id, `https://www.oncokb.org/gene/${gene}`, 'gene'), specific: false } : L(id, 'https://www.oncokb.org', 'home');
    }
    case 'civic':
      if (input.civic?.variantId) return L(id, `https://civicdb.org/variants/${input.civic.variantId}`, 'variant');
      if (input.civic?.geneId) return L(id, `https://civicdb.org/features/${input.civic.geneId}`, 'gene');
      return L(id, 'https://civicdb.org', 'home');
    case 'cancerhotspots':
      if (gene && sp) return L(id, `https://www.cancerhotspots.org/#/residue/${gene}/${sp.residue}`, 'variant');
      return gene ? L(id, `https://www.cancerhotspots.org/#/gene/${gene}`, 'gene') : L(id, 'https://www.cancerhotspots.org', 'home');
    case 'cosmic':
      return gene ? L(id, `https://cancer.sanger.ac.uk/cosmic/gene/analysis?ln=${gene}`, 'gene') : L(id, 'https://cancer.sanger.ac.uk/cosmic', 'home');
    case 'clinvar':
      if (hgvs) return L(id, `https://www.ncbi.nlm.nih.gov/clinvar/?term=${enc(hgvs)}`, 'variant');
      return gene ? L(id, `https://www.ncbi.nlm.nih.gov/clinvar/?term=${gene}%5Bgene%5D`, 'gene') : L(id, 'https://www.ncbi.nlm.nih.gov/clinvar/', 'home');
    case 'clingen':
      return gene ? L(id, `https://search.clinicalgenome.org/kb/genes?page=1&size=25&search=${gene}`, 'gene') : L(id, 'https://search.clinicalgenome.org/kb/genes', 'home');
    case 'litvar2':
      if (gene && sp) return L(id, `https://www.ncbi.nlm.nih.gov/research/litvar2/docsum?text=${enc(`${geneRaw} ${sp.short}`)}`, 'variant');
      return gene ? L(id, `https://www.ncbi.nlm.nih.gov/research/litvar2/docsum?text=${gene}`, 'gene') : L(id, 'https://www.ncbi.nlm.nih.gov/research/litvar2/', 'home');
    case 'mavedb':
      return gene ? L(id, `https://www.mavedb.org/genes/${gene}`, 'gene') : L(id, 'https://www.mavedb.org', 'home');
    case 'uniprot': {
      const acc = input.uniprotAccession.trim();
      if (acc) return L(id, `https://www.uniprot.org/uniprotkb/${enc(acc)}/entry`, 'gene');
      return gene ? L(id, `https://www.uniprot.org/uniprotkb?query=gene_exact:${gene}+AND+organism_id:9606`, 'gene') : L(id, 'https://www.uniprot.org', 'home');
    }
    case 'spliceai': {
      const hg = v.genomeBuild === 'GRCh37' ? '37' : '38';
      return c
        ? L(id, `https://spliceailookup.broadinstitute.org/#variant=chr${c.chr}-${c.pos}-${c.ref}-${c.alt}&hg=${hg}&bc=basic&distance=500&mask=0&ra=0`, 'variant')
        : L(id, 'https://spliceailookup.broadinstitute.org', 'home');
    }
  }
}
