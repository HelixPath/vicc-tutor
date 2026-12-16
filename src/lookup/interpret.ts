// Pure functions that turn API responses into identity data, suggestions and notes.
// No numeric clinical thresholds are applied here: scores are shown as the tools report them and
// the resident chooses the prediction / status in the wizard.

import type { VariantType } from '../engine/types';
import { parseProteinSubstitution, type ProteinSubstitution } from './parse';
import type { Coords } from './types';

// --------------------------------------------------------------------------- Ensembl VEP

export interface VepTranscript {
  transcript_id: string;
  gene_symbol?: string;
  consequence_terms?: string[];
  hgvsc?: string;
  hgvsp?: string;
  /** Set on the MANE Select transcript when VEP is called with mane=1. */
  mane_select?: string;
  protein_start?: number;
  amino_acids?: string;
  am_class?: string;
  am_pathogenicity?: number;
  alphamissense?: { am_class?: string; am_pathogenicity?: number };
  cadd_phred?: number;
  spliceai?: Record<string, number | string>;
}

export interface VepRecord {
  seq_region_name: string;
  /** Strand of the input (the transcript for HGVS input); alleles are given on this strand. */
  strand?: number;
  start: number;
  end: number;
  allele_string: string;
  transcript_consequences?: VepTranscript[];
}

/** The consequence block for the requested transcript (exact version first, then same accession). */
export function pickTranscript(rec: VepRecord, transcript: string): { tc: VepTranscript; exact: boolean } | null {
  const list = rec.transcript_consequences ?? [];
  const exact = list.find((t) => t.transcript_id.toUpperCase() === transcript.toUpperCase());
  if (exact) return { tc: exact, exact: true };
  const base = transcript.split('.')[0]!.toUpperCase();
  const same = list.find((t) => t.transcript_id.toUpperCase().split('.')[0] === base);
  return same ? { tc: same, exact: false } : null;
}

export const revcomp = (seq: string) =>
  [...seq.toUpperCase()]
    .reverse()
    .map((b) => ({ A: 'T', C: 'G', G: 'C', T: 'A', N: 'N' })[b] ?? b)
    .join('');

/** Bases of upstream sequence fetched so an insertion or deletion can be shifted left. */
export const LEFT_WINDOW = 200;

/** Genomic span (+ strand) to fetch so the reference can be checked. For an insertion or deletion
 *  it includes LEFT_WINDOW bases upstream, for left-alignment and the VCF anchor base. */
export function referenceSpan(rec: VepRecord): { start: number; end: number } {
  const [ref, alt] = rec.allele_string.split('/');
  if (ref !== '-' && alt !== '-') return { start: rec.start, end: rec.end };
  const start = Math.max(1, rec.start - LEFT_WINDOW);
  return ref === '-' ? { start, end: rec.start - 1 } : { start, end: rec.end }; // insertion: VEP start = end + 1
}

export type VcfResult = { ok: true; coords: Coords } | { ok: false; reason: string };

/** VCF-style chrom/pos/ref/alt (+ strand, left-aligned) from a VEP record.
 *  VEP gives the alleles of an HGVS input on the transcript's strand (`strand: -1` for genes on the
 *  minus strand), so they are reverse-complemented then. HGVS places an indel in a repeat at its
 *  3' end, VCF (and gnomAD) at its left end, so indels are shifted left. `genome` is the + strand
 *  reference over referenceSpan(rec); the reference allele must match it. */
export function vcfFromVep(rec: VepRecord, genome: string): VcfResult {
  const parts = rec.allele_string.split('/');
  if (parts.length !== 2) return { ok: false, reason: `several alleles (${rec.allele_string})` };
  const minus = rec.strand === -1;
  const orient = (a: string) => (a === '-' ? '' : minus ? revcomp(a) : a.toUpperCase());
  const ref = orient(parts[0]!);
  const alt = orient(parts[1]!);
  const g = genome.trim().toUpperCase();
  const chrom = rec.seq_region_name.replace(/^chr/i, '');
  const span = referenceSpan(rec);
  const base = (pos: number) => g[pos - span.start] ?? '';

  if (ref !== '' && alt !== '') {
    if (g !== ref) return { ok: false, reason: `reference allele ${ref} does not match the genome (${g || 'no sequence'})` };
    return { ok: true, coords: { chrom, pos: rec.start, ref, alt } };
  }
  if (ref === '' && alt === '') return { ok: false, reason: 'empty alleles' };
  // Deletion: ref is removed starting at rec.start. Insertion: alt goes in just before rec.start.
  if (ref !== '' && g.slice(rec.start - span.start) !== ref) {
    return { ok: false, reason: `deleted bases ${ref} do not match the genome` };
  }
  let seq = ref || alt;
  let p = rec.start;
  while (p - 1 > span.start && base(p - 1) === seq[seq.length - 1]) {
    seq = base(p - 1) + seq.slice(0, -1);
    p -= 1;
  }
  if (p - 1 <= span.start) return { ok: false, reason: 'the repeat is too long to left-align' };
  const anchor = base(p - 1);
  if (!/^[ACGTN]$/.test(anchor)) return { ok: false, reason: 'no reference sequence' };
  return ref !== ''
    ? { ok: true, coords: { chrom, pos: p - 1, ref: anchor + seq, alt: anchor } }
    : { ok: true, coords: { chrom, pos: p - 1, ref: anchor, alt: anchor + seq } };
}

/** "NP_000242.1:p.Ser676Leu" → "p.Ser676Leu"; '' when VEP gives none. */
export function shortHgvsp(hgvsp: string | undefined): string {
  if (!hgvsp) return '';
  const i = hgvsp.indexOf(':');
  return decodeURIComponent(i >= 0 ? hgvsp.slice(i + 1) : hgvsp);
}

// TODO(clinical-review): mapping of Sequence Ontology terms (as reported by VEP) to the wizard's
// variant types. Order decides which wins when VEP reports several terms for one transcript.
const SO_TO_TYPE: [string, VariantType][] = [
  ['frameshift_variant', 'frameshift'],
  ['stop_gained', 'nonsense'],
  ['splice_acceptor_variant', 'canonical splice'],
  ['splice_donor_variant', 'canonical splice'],
  ['start_lost', 'start loss'],
  ['stop_lost', 'stop loss'],
  ['inframe_insertion', 'in-frame indel'],
  ['inframe_deletion', 'in-frame indel'],
  ['missense_variant', 'missense'],
  ['synonymous_variant', 'synonymous'],
];

export function variantTypeFromTerms(terms: string[]): VariantType {
  for (const [so, type] of SO_TO_TYPE) if (terms.includes(so)) return type;
  return 'other';
}

export function alphaMissense(tc: VepTranscript): { score: number; cls: string } | null {
  const score = tc.alphamissense?.am_pathogenicity ?? tc.am_pathogenicity;
  const cls = tc.alphamissense?.am_class ?? tc.am_class ?? '';
  return typeof score === 'number' ? { score, cls } : null;
}

/** Highest of the four SpliceAI delta scores (DS_AG, DS_AL, DS_DG, DS_DL). */
export function spliceAiMax(tc: VepTranscript): { max: number; detail: string } | null {
  const s = tc.spliceai;
  if (!s) return null;
  const keys = ['DS_AG', 'DS_AL', 'DS_DG', 'DS_DL'] as const;
  const vals = keys.map((k) => Number(s[k])).filter((n) => Number.isFinite(n));
  if (vals.length === 0) return null;
  return { max: Math.max(...vals), detail: keys.map((k) => `${k} ${s[k] ?? '–'}`).join(', ') };
}

// --------------------------------------------------------------------------- MyVariant (REVEL)

/** REVEL score(s) from dbNSFP via MyVariant.info. Several transcripts may give several values. */
export function revelScores(json: unknown): number[] {
  const revel = (json as { dbnsfp?: { revel?: { score?: number | number[] } } })?.dbnsfp?.revel?.score;
  const arr = Array.isArray(revel) ? revel : revel === undefined ? [] : [revel];
  return [...new Set(arr.filter((n): n is number => typeof n === 'number'))];
}

// --------------------------------------------------------------------------- gnomAD

interface GnomadPop {
  id: string;
  ac: number;
  an: number;
}
interface GnomadSet {
  ac: number;
  an: number;
  filters?: string[];
  populations?: GnomadPop[];
}
export interface GnomadVariant {
  variant_id: string;
  exome: GnomadSet | null;
  genome: GnomadSet | null;
}

export interface GnomadSummary {
  overallAf: number;
  /** Highest allele frequency among genetic ancestry groups (exome + genome combined). */
  maxPopAf: number;
  maxPop: string;
  filters: string[];
}

// TODO(clinical-review): every ancestry group counts (including "remaining", ASJ, FIN, MID), with
// exome and genome counts added together as the gnomAD browser does. Sex splits (…_XX, …_XY) and
// the small HGDP / 1000 Genomes reference panels inside gnomAD genomes (ids like "hgdp:surui") are
// ignored. Check whether the SOP means gnomAD's "grpmax" (which leaves out some groups).
export function summariseGnomad(v: GnomadVariant): GnomadSummary {
  const sets = [v.exome, v.genome].filter((s): s is GnomadSet => !!s);
  let ac = 0;
  let an = 0;
  const pops = new Map<string, { ac: number; an: number }>();
  const filters: string[] = [];
  for (const s of sets) {
    ac += s.ac;
    an += s.an;
    for (const f of s.filters ?? []) filters.push(f);
    for (const p of s.populations ?? []) {
      if (p.id.includes('_') || p.id.includes(':')) continue;
      const cur = pops.get(p.id) ?? { ac: 0, an: 0 };
      pops.set(p.id, { ac: cur.ac + p.ac, an: cur.an + p.an });
    }
  }
  let maxPopAf = 0;
  let maxPop = '';
  for (const [id, c] of pops) {
    if (c.an > 0 && c.ac / c.an > maxPopAf) {
      maxPopAf = c.ac / c.an;
      maxPop = id;
    }
  }
  return { overallAf: an > 0 ? ac / an : 0, maxPopAf, maxPop, filters: [...new Set(filters)] };
}

// --------------------------------------------------------------------------- ClinVar

export interface ClinvarSummary {
  uid: string;
  title: string;
  accession: string;
  germline_classification?: { description?: string; review_status?: string };
  oncogenicity_classification?: { description?: string; review_status?: string };
}

/** The 20 standard amino acids, one-letter codes. */
export const AMINO_ACIDS = 'ACDEFGHIKLMNPQRSTVWY';

/** A ClinVar title on the same transcript (any version) with a substitution at the same residue, or null. */
export function clinvarResidueMatch(title: string, transcript: string, sub: ProteinSubstitution): ProteinSubstitution | null {
  const base = transcript.split('.')[0]!.toUpperCase();
  const m = /^(NM_\d+)(?:\.\d+)?(?:\([^)]*\))?:c\.\S+ \((p\.[^)]+)\)/i.exec(title.trim());
  if (!m || m[1]!.toUpperCase() !== base) return null;
  const theirs = parseProteinSubstitution(m[2]!);
  return theirs && theirs.refAa === sub.refAa && theirs.pos === sub.pos ? theirs : null;
}

// ClinVar oncogenicity classes shown as prior classifications for OS1 / OM4 (user's decision 2026-12-15:
// Likely oncogenic is suggested too).
const ONCOGENIC_CLASSES = new Set(['oncogenic', 'likely oncogenic']);

export function isOncogenicClass(description: string | undefined): boolean {
  return ONCOGENIC_CLASSES.has((description ?? '').trim().toLowerCase());
}

/** Does a ClinVar title such as "NM_000251.3(MSH2):c.2027C>T (p.Ser676Leu)" name exactly this change?
 *  The transcript version may differ (reported in the note). */
export function clinvarTitleMatches(title: string, transcript: string, cDot: string): boolean {
  const base = transcript.split('.')[0]!.toUpperCase();
  const m = /^(NM_\d+)(?:\.\d+)?(?:\([^)]*\))?:(c\.[^\s]+)/i.exec(title.trim());
  return !!m && m[1]!.toUpperCase() === base && m[2] === cDot;
}

// TODO(clinical-review): which ClinVar germline classifications tick the "germline P/LP" box.
const GERMLINE_PLP = new Set(['pathogenic', 'likely pathogenic', 'pathogenic/likely pathogenic']);

export function isGermlinePlp(description: string | undefined): boolean {
  return GERMLINE_PLP.has((description ?? '').trim().toLowerCase());
}

// --------------------------------------------------------------------------- UniProt

export interface UniprotFeature {
  type: string;
  description?: string;
  location: { start: { value: number }; end: { value: number } };
}

export interface UniprotEntry {
  primaryAccession: string;
  sequence?: { value: string };
  features?: UniprotFeature[];
}

export function featuresAt(entry: UniprotEntry, residue: number): UniprotFeature[] {
  return (entry.features ?? []).filter((f) => f.location.start.value <= residue && residue <= f.location.end.value);
}

export function describeFeature(f: UniprotFeature): string {
  const range =
    f.location.start.value === f.location.end.value ? `${f.location.start.value}` : `${f.location.start.value}–${f.location.end.value}`;
  return `${f.type}${f.description ? `: ${f.description}` : ''} (${range})`;
}

// --------------------------------------------------------------------------- cancerhotspots.org

export interface HotspotRecord {
  residue: string;
  tumorCount: number;
  transcriptId?: string;
  variantAminoAcid?: Record<string, number>;
}

/** Find the hotspot entry for a residue such as "S676". */
export function findHotspot(list: HotspotRecord[], refAa: string, pos: number): HotspotRecord | null {
  return list.find((h) => h.residue === `${refAa}${pos}`) ?? null;
}

/** Residue with the same number but a different reference amino acid: transcript numbering may differ. */
export function hotspotNumberMismatch(list: HotspotRecord[], refAa: string, pos: number): HotspotRecord | null {
  return list.find((h) => Number(h.residue.slice(1)) === pos && h.residue[0] !== refAa) ?? null;
}
