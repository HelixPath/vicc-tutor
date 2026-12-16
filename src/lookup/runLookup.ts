// Online lookup: resolve a pasted HGVS with Ensembl VEP, then query the other sources in parallel.
// Every source is optional except VEP; a failing source is reported and the rest carry on.
// Only public APIs that allow calls from a web page are used (checked 2026-12-14). OncoKB and
// COSMIC need a licence, GeneBe and LitVar2 refuse browser calls: they stay as links.

import { formatMaf } from '../engine/format';
import {
  AMINO_ACIDS,
  alphaMissense,
  clinvarResidueMatch,
  isOncogenicClass,
  clinvarTitleMatches,
  describeFeature,
  featuresAt,
  findHotspot,
  hotspotNumberMismatch,
  isGermlinePlp,
  referenceSpan,
  pickTranscript,
  revelScores,
  shortHgvsp,
  spliceAiMax,
  summariseGnomad,
  variantTypeFromTerms,
  vcfFromVep,
  type ClinvarSummary,
  type GnomadVariant,
  type HotspotRecord,
  type UniprotEntry,
  type VepRecord,
  type VepTranscript,
} from './interpret';
import { parseProteinSubstitution, parseQuery, proteinPosition, type ParsedQuery, type ProteinSubstitution } from './parse';
import type { GeneRole } from '../engine/types';
import type { Coords, FetchLike, LookupNote, LookupOutcome, SourceName, SourceStatus, Suggestion, VariantIdentity } from './types';

export const API = {
  vep38: 'https://rest.ensembl.org',
  vep37: 'https://grch37.rest.ensembl.org',
  myvariant: 'https://myvariant.info/v1/variant',
  gnomad: 'https://gnomad.broadinstitute.org/api',
  eutils: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils',
  uniprot: 'https://rest.uniprot.org/uniprotkb/search',
  hotspots: 'https://www.cancerhotspots.org/api/hotspots/single/byGene',
  civic: 'https://civicdb.org/api/graphql',
  mavedb: 'https://api.mavedb.org/api/v1/score-sets/search',
  oncokbGenes: 'https://www.oncokb.org/api/v1/utils/cancerGeneList',
};

const TIMEOUT_MS = 45_000;
/** Waits before retrying. Exported so tests can shorten them. */
export const RETRY_DELAYS_MS = [2_000, 5_000];

class HttpError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

/** fetch with a timeout and retries on network errors, 429 and 5xx (Ensembl is often busy). */
async function fetchRetry(f: FetchLike, url: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await f(url, { ...init, signal: ctrl.signal });
      if (res.status !== 429 && res.status < 500) return res;
      lastErr = new HttpError(res.status);
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/** JSON body; null for 404 when allowed. A 400 carries the body (VEP explains bad HGVS there). */
export async function getJson(f: FetchLike, url: string, init?: RequestInit, allow404 = false, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const res = await fetchRetry(f, url, init, timeoutMs);
  if (res.ok) return res.json();
  if (allow404 && res.status === 404) return null;
  const body = await res.json().catch(() => null);
  throw Object.assign(new HttpError(res.status), { body });
}

const postJson = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(body),
});

export const vepUrl = (base: string, hgvs: string, extra = '') =>
  `${base}/vep/human/hgvs/${encodeURIComponent(hgvs)}?content-type=application/json&refseq=1&hgvs=1${extra}`;

async function genomeSeq(f: FetchLike, base: string, chrom: string, start: number, end: number): Promise<string> {
  const res = await fetchRetry(f, `${base}/sequence/region/human/${chrom}:${start}..${end}:1?content-type=text/plain`);
  if (!res.ok) throw new HttpError(res.status);
  return (await res.text()).trim();
}

/** Coordinates checked against the reference genome; a note explains any failure. */
async function coordsFrom(f: FetchLike, base: string, rec: VepRecord, build: string, out: LookupOutcome): Promise<Coords | null> {
  const span = referenceSpan(rec);
  let seq = '';
  try {
    seq = await genomeSeq(f, base, rec.seq_region_name, span.start, span.end);
  } catch {
    note(out, {
      step: '6.2',
      source: 'Ensembl VEP',
      tone: 'caution',
      text: `Could not read the ${build} reference sequence to check the position. Enter the ${build} position by hand.`,
    });
    return null;
  }
  const r = vcfFromVep(rec, seq);
  if (r.ok) return r.coords;
  note(out, {
    step: '6.2',
    source: 'Ensembl VEP',
    tone: 'caution',
    text: `No ${build} position filled in: ${r.reason} at ${rec.seq_region_name}:${rec.start}. Enter it by hand.`,
  });
  return null;
}

function vepError(e: unknown): string {
  const body = (e as { body?: { error?: string } }).body;
  if (body?.error) return `Ensembl VEP could not read this variant: ${body.error}`;
  return `Ensembl VEP did not answer (${e instanceof Error ? e.message : 'network error'}). Try again in a minute.`;
}

// ---------------------------------------------------------------------------

export async function runLookup(input: string, f: FetchLike = fetch): Promise<LookupOutcome> {
  const out: LookupOutcome = { identity: null, suggestions: [], notes: [], sources: {}, error: null };
  const parsed = parseQuery(input);
  if (!parsed.ok) return { ...out, error: parsed.error };
  const q = parsed.value;
  const hgvs = `${q.transcript}:${q.cDot}`;

  // 1. Resolve with VEP (GRCh38). Required.
  let rec: VepRecord;
  try {
    const json = (await getJson(f, vepUrl(API.vep38, hgvs))) as VepRecord[];
    if (!Array.isArray(json) || !json[0]) throw new Error('empty response');
    rec = json[0];
    out.sources['Ensembl VEP'] = 'ok';
  } catch (e) {
    out.sources['Ensembl VEP'] = 'failed';
    return { ...out, error: vepError(e) };
  }
  const picked = pickTranscript(rec, q.transcript);
  if (!picked) {
    return { ...out, error: `Ensembl VEP resolved the position but did not report transcript ${q.transcript}.` };
  }
  const tc = picked.tc;
  const identity: VariantIdentity = {
    gene: tc.gene_symbol ?? q.gene,
    transcript: q.transcript,
    cDot: q.cDot,
    pDot: shortHgvsp(tc.hgvsp),
    consequenceTerms: tc.consequence_terms ?? [],
    grch38: await coordsFrom(f, API.vep38, rec, 'GRCh38', out),
    grch37: null,
  };
  out.identity = identity;
  checkIdentity(out, q, picked.exact, identity);

  const sub = parseProteinSubstitution(identity.pDot || q.pDot);
  const residue = sub?.pos ?? proteinPosition(identity.pDot || q.pDot);

  // 2. Everything else in parallel.
  const tasks: [SourceName, () => Promise<SourceStatus>][] = [
    ['Ensembl VEP (GRCh37)', () => grch37(f, hgvs, q.transcript, identity, out)],
    ['Ensembl VEP (scores)', () => vepScores(f, hgvs, q.transcript, out)],
    ['MyVariant.info', () => revel(f, identity.grch38, out)],
    ['gnomAD', () => gnomad(f, identity.grch38, out)],
    ['ClinVar', () => clinvar(f, q, identity.gene, out)],
    ['UniProt', () => uniprot(f, identity.gene, sub, residue, out)],
    ['cancerhotspots.org', () => hotspots(f, identity.gene, sub, out)],
    ['CIViC', () => civic(f, identity.gene, sub, out)],
    ['MaveDB', () => mavedb(f, identity.gene, out)],
    ['OncoKB gene list', () => oncokbGeneRole(f, identity.gene, q.transcript, out)],
    ['ClinVar (same residue)', () => clinvarResidue(f, identity.gene, q.transcript, sub, out)],
    ['CIViC assertions', () => civicAssertions(f, identity.gene, sub, out)],
  ];
  const results = await Promise.allSettled(tasks.map(([, run]) => run()));
  results.forEach((r, i) => {
    out.sources[tasks[i]![0]] = r.status === 'fulfilled' ? r.value : 'failed';
  });

  out.suggestions.unshift(
    suggestion({
      step: '6.2',
      field: 'Variant type',
      value: variantTypeFromTerms(identity.consequenceTerms),
      detail: `VEP consequence for ${tc.transcript_id}: ${identity.consequenceTerms.join(', ') || 'none reported'}.`,
      source: 'Ensembl VEP',
      target: { kind: 'variantType', value: variantTypeFromTerms(identity.consequenceTerms) },
    }),
  );
  return out;
}

function suggestion(s: Omit<Suggestion, 'id' | 'status'>): Suggestion {
  const t = s.target;
  const id = t.kind === 'toolScore' ? `toolScore-${t.tool}` : t.kind === 'priorClassification' ? `prior-${t.ref}` : t.kind;
  return { ...s, id, status: 'pending' };
}

function note(out: LookupOutcome, n: LookupNote) {
  out.notes.push(n);
}

function checkIdentity(out: LookupOutcome, q: ParsedQuery, exact: boolean, id: VariantIdentity) {
  if (!exact) {
    note(out, {
      step: '6.2',
      source: 'Ensembl VEP',
      tone: 'caution',
      text: `VEP does not have ${q.transcript} exactly; it used another version of the same transcript. Check the c. position still matches.`,
    });
  }
  if (q.gene && id.gene && q.gene !== id.gene) {
    note(out, {
      step: '6.2',
      source: 'Ensembl VEP',
      tone: 'caution',
      text: `You typed gene ${q.gene} but VEP reports ${id.gene} for this transcript.`,
    });
  }
  if (q.pDot && id.pDot) {
    const a = parseProteinSubstitution(q.pDot)?.short;
    const b = parseProteinSubstitution(id.pDot)?.short;
    const same = a && b ? a === b : q.pDot.replace(/[()]/g, '') === id.pDot.replace(/[()]/g, '');
    if (!same) {
      note(out, {
        step: '6.2',
        source: 'Ensembl VEP',
        tone: 'caution',
        text: `You typed ${q.pDot} but VEP computes ${id.pDot} from ${q.cDot}. The wizard now shows VEP's p. notation: check which is right.`,
      });
    }
  }
}

// --------------------------------------------------------------------------- sources

async function grch37(f: FetchLike, hgvs: string, transcript: string, id: VariantIdentity, out: LookupOutcome): Promise<SourceStatus> {
  const json = (await getJson(f, vepUrl(API.vep37, hgvs))) as VepRecord[];
  const rec = json?.[0];
  if (!rec || !pickTranscript(rec, transcript)) return 'not found';
  id.grch37 = await coordsFrom(f, API.vep37, rec, 'GRCh37', out);
  return id.grch37 ? 'ok' : 'not found';
}

async function vepScores(f: FetchLike, hgvs: string, transcript: string, out: LookupOutcome): Promise<SourceStatus> {
  const json = (await getJson(f, vepUrl(API.vep38, hgvs, '&AlphaMissense=1&CADD=1&SpliceAI=1'))) as VepRecord[];
  const rec = json?.[0];
  const tc: VepTranscript | undefined = rec ? pickTranscript(rec, transcript)?.tc : undefined;
  if (!tc) return 'not found';
  let any = false;
  const am = alphaMissense(tc);
  if (am) {
    any = true;
    out.suggestions.push(
      suggestion({
        step: '6.8',
        field: 'AlphaMissense score',
        value: String(am.score),
        detail: am.cls ? `AlphaMissense's own class: ${am.cls.replace(/_/g, ' ')}.` : undefined,
        source: 'Ensembl VEP (scores)',
        target: { kind: 'toolScore', tool: 'AlphaMissense', score: String(am.score) },
      }),
    );
  }
  if (typeof tc.cadd_phred === 'number') {
    any = true;
    out.suggestions.push(
      suggestion({
        step: '6.8',
        field: 'CADD score',
        value: `${tc.cadd_phred} (PHRED)`,
        source: 'Ensembl VEP (scores)',
        target: { kind: 'toolScore', tool: 'CADD', score: `${tc.cadd_phred} (PHRED)` },
      }),
    );
  }
  const sp = spliceAiMax(tc);
  if (sp) {
    any = true;
    out.suggestions.push(
      suggestion({
        step: '6.8',
        field: 'SpliceAI score',
        value: `max Δ ${sp.max}`,
        detail: `Delta scores: ${sp.detail}.`,
        source: 'Ensembl VEP (scores)',
        target: { kind: 'toolScore', tool: 'SpliceAI', score: `max Δ ${sp.max} (${sp.detail})` },
      }),
    );
  }
  return any ? 'ok' : 'not found';
}

async function revel(f: FetchLike, c: Coords | null, out: LookupOutcome): Promise<SourceStatus> {
  if (!c || c.ref.length !== 1 || c.alt.length !== 1) return 'skipped'; // REVEL covers missense SNVs only
  const url = `${API.myvariant}/${encodeURIComponent(`chr${c.chrom}:g.${c.pos}${c.ref}>${c.alt}`)}?assembly=hg38&fields=dbnsfp.revel`;
  const json = await getJson(f, url, undefined, true);
  const scores = revelScores(json);
  if (scores.length === 0) return 'not found';
  const value = scores.join(' / ');
  out.suggestions.push(
    suggestion({
      step: '6.8',
      field: 'REVEL score',
      value,
      detail: scores.length > 1 ? 'dbNSFP gives different REVEL scores for different transcripts.' : undefined,
      source: 'MyVariant.info',
      target: { kind: 'toolScore', tool: 'REVEL', score: value },
    }),
  );
  return 'ok';
}

const GNOMAD_QUERY = `query($id: String!) { variant(variantId: $id, dataset: gnomad_r4) { variant_id
  exome { ac an filters populations { id ac an } } genome { ac an filters populations { id ac an } } } }`;

async function gnomad(f: FetchLike, c: Coords | null, out: LookupOutcome): Promise<SourceStatus> {
  if (!c) return 'skipped';
  const variantId = `${c.chrom}-${c.pos}-${c.ref}-${c.alt}`;
  const url = `https://gnomad.broadinstitute.org/variant/${variantId}?dataset=gnomad_r4`;
  const json = (await getJson(f, API.gnomad, postJson({ query: GNOMAD_QUERY, variables: { id: variantId } }))) as {
    data?: { variant: GnomadVariant | null };
    errors?: { message: string }[];
  };
  const v = json?.data?.variant;
  const version = 'v4 (gnomad_r4)';
  if (!v) {
    if (!json?.errors?.some((e) => /not found/i.test(e.message))) throw new Error(json?.errors?.[0]?.message ?? 'no data');
    out.suggestions.push(
      suggestion({
        step: '6.3',
        field: 'gnomAD status',
        value: 'absent',
        detail: `${variantId} is not in gnomAD v4 (exomes or genomes).`,
        source: 'gnomAD',
        url,
        target: { kind: 'gnomad', absent: true, maxMaf: null, version },
      }),
    );
    note(out, {
      step: '6.3',
      source: 'gnomAD',
      tone: 'caution',
      url,
      text: 'Not found can also mean the position is poorly covered. Open the gnomAD page and check coverage before calling it absent.',
    });
    return 'not found';
  }
  const s = summariseGnomad(v);
  const maf = Number(s.maxPopAf.toPrecision(3)); // display only
  out.suggestions.push(
    suggestion({
      step: '6.3',
      field: 'Highest population MAF',
      value: `${maf} (${formatMaf(maf)}${s.maxPop ? `, ${s.maxPop}` : ''})`,
      detail: `Overall allele frequency ${formatMaf(s.overallAf)}. Exome and genome counts are added together. Choose the gnomAD status yourself.`,
      source: 'gnomAD',
      url,
      target: { kind: 'gnomad', absent: false, maxMaf: s.maxPopAf, version }, // exact value: rounding could cross a threshold
    }),
  );
  if (s.filters.length > 0) {
    note(out, {
      step: '6.3',
      source: 'gnomAD',
      tone: 'caution',
      url,
      text: `gnomAD flags this variant: ${s.filters.join(', ')}. Check data quality on the gnomAD page.`,
    });
  }
  return 'ok';
}

async function clinvar(f: FetchLike, q: ParsedQuery, gene: string, out: LookupOutcome): Promise<SourceStatus> {
  const term = gene ? `${gene}[gene] AND "${q.cDot}"` : `"${q.transcript}:${q.cDot}"`;
  const search = (await getJson(f, `${API.eutils}/esearch.fcgi?db=clinvar&retmode=json&retmax=50&term=${encodeURIComponent(term)}`)) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = search?.esearchresult?.idlist ?? [];
  const searchUrl = `https://www.ncbi.nlm.nih.gov/clinvar/?term=${encodeURIComponent(`${q.transcript}:${q.cDot}`)}`;
  let match: ClinvarSummary | undefined;
  if (ids.length > 0) {
    const sum = (await getJson(f, `${API.eutils}/esummary.fcgi?db=clinvar&retmode=json&id=${ids.join(',')}`)) as {
      result?: Record<string, ClinvarSummary> & { uids?: string[] };
    };
    const r = sum?.result;
    match = (r?.uids ?? []).map((u) => r![u] as ClinvarSummary).find((s) => s && clinvarTitleMatches(s.title, q.transcript, q.cDot));
  }
  if (!match) {
    note(out, {
      step: '6.4',
      source: 'ClinVar',
      tone: 'info',
      url: searchUrl,
      text: `No ClinVar record found for ${q.transcript}:${q.cDot}. Search ClinVar yourself to be sure.`,
    });
    return 'not found';
  }
  const cls = match.germline_classification?.description ?? 'no germline classification';
  const review = match.germline_classification?.review_status ?? '';
  const url = `https://www.ncbi.nlm.nih.gov/clinvar/variation/${match.uid}/`;
  const noteText = `${cls}${review ? `; ${review}` : ''}; ${match.accession}`;
  out.suggestions.push(
    suggestion({
      step: '6.4',
      field: 'ClinVar note',
      value: noteText,
      detail: `${match.title}. ${isGermlinePlp(cls) ? 'Accepting also ticks the germline P/LP box.' : 'Accepting leaves the germline P/LP box unticked.'}`,
      source: 'ClinVar',
      url,
      target: { kind: 'clinvar', germlinePathogenic: isGermlinePlp(cls), note: noteText },
    }),
  );
  return 'ok';
}

const UNIPROT_FIELDS = 'accession,sequence,ft_domain,ft_region,ft_act_site,ft_binding,ft_motif,ft_zn_fing,ft_dna_bind,ft_site';

async function uniprot(
  f: FetchLike,
  gene: string,
  sub: ProteinSubstitution | null,
  residue: number | null,
  out: LookupOutcome,
): Promise<SourceStatus> {
  if (!gene) return 'skipped';
  const query = `gene_exact:${gene} AND organism_id:9606 AND reviewed:true`;
  const json = (await getJson(f, `${API.uniprot}?query=${encodeURIComponent(query)}&fields=${UNIPROT_FIELDS}&format=json&size=1`)) as {
    results?: UniprotEntry[];
  };
  const entry = json?.results?.[0];
  if (!entry) return 'not found';
  const url = `https://www.uniprot.org/uniprotkb/${entry.primaryAccession}/entry#family_and_domains`;
  out.suggestions.push(
    suggestion({
      step: '6.6',
      field: 'UniProt accession',
      value: entry.primaryAccession,
      detail: `Reviewed human entry for ${gene}.`,
      source: 'UniProt',
      url,
      target: { kind: 'uniprotAccession', accession: entry.primaryAccession },
    }),
  );
  if (residue === null) return 'ok';
  const seqAa = entry.sequence?.value[residue - 1];
  if (sub && seqAa && seqAa !== sub.refAa) {
    note(out, {
      step: '6.6',
      source: 'UniProt',
      tone: 'caution',
      url,
      text: `UniProt's canonical sequence has ${seqAa} at position ${residue}, not ${sub.refAa}: its numbering differs from this transcript. Domain positions were not matched; check the isoform.`,
    });
    return 'ok';
  }
  const feats = featuresAt(entry, residue);
  if (feats.length === 0) {
    note(out, {
      step: '6.6',
      source: 'UniProt',
      tone: 'info',
      url,
      text: `UniProt lists no domain, region or site covering residue ${residue}.`,
    });
    return 'ok';
  }
  const text = `Residue ${residue}: ${feats.map(describeFeature).join('; ')}`;
  out.suggestions.push(
    suggestion({
      step: '6.6',
      field: 'Domain description',
      value: text,
      detail: 'Whether this counts as a critical, well-established domain is your call.',
      source: 'UniProt',
      url,
      target: { kind: 'domainDescription', text },
    }),
  );
  return 'ok';
}

async function hotspots(f: FetchLike, gene: string, sub: ProteinSubstitution | null, out: LookupOutcome): Promise<SourceStatus> {
  if (!gene || !sub) return 'skipped';
  const list = ((await getJson(f, `${API.hotspots}/${encodeURIComponent(gene)}`, undefined, true)) ?? []) as HotspotRecord[];
  const url = 'https://www.cancerhotspots.org';
  const hit = findHotspot(list, sub.refAa, sub.pos);
  if (!hit) {
    const other = hotspotNumberMismatch(list, sub.refAa, sub.pos);
    note(out, {
      step: '6.5',
      source: 'cancerhotspots.org',
      tone: other ? 'caution' : 'info',
      url,
      text: other
        ? `cancerhotspots.org lists ${other.residue} (transcript ${other.transcriptId ?? 'unknown'}), not ${sub.refAa}${sub.pos}: its residue numbering may differ from your transcript.`
        : `${gene} ${sub.refAa}${sub.pos} is not listed as a hotspot at cancerhotspots.org. That list holds only statistically significant hotspots, so this is not a count of zero: check COSMIC for counts.`,
    });
    return 'not found';
  }
  const exact = hit.variantAminoAcid?.[sub.altAa] ?? 0;
  const breakdown = Object.entries(hit.variantAminoAcid ?? {})
    .map(([aa, n]) => `${aa} ${n}`)
    .join(', ');
  out.suggestions.push(
    suggestion({
      step: '6.5',
      field: 'Hotspot counts',
      value: `${hit.tumorCount} tumours at ${hit.residue}; ${exact} with ${sub.short}`,
      detail: `Changes at this residue: ${breakdown || 'none listed'}. cancerhotspots.org numbers residues on ${hit.transcriptId ?? 'its own transcript'}.`,
      source: 'cancerhotspots.org',
      url,
      target: { kind: 'hotspotCounts', atResidue: hit.tumorCount, exact },
    }),
  );
  return 'ok';
}

async function civic(f: FetchLike, gene: string, sub: ProteinSubstitution | null, out: LookupOutcome): Promise<SourceStatus> {
  if (!gene || !sub) return 'skipped';
  const query = 'query($g: String!, $v: String!) { gene(entrezSymbol: $g) { variants(name: $v, first: 10) { nodes { id name } } } }';
  const json = (await getJson(f, API.civic, postJson({ query, variables: { g: gene, v: sub.short } }))) as {
    data?: { gene: { variants: { nodes: { id: number; name: string }[] } } | null };
  };
  const nodes = (json?.data?.gene?.variants.nodes ?? []).filter((n) => n.name === sub.short);
  if (nodes.length === 0) {
    note(out, {
      step: '6.4',
      source: 'CIViC',
      tone: 'info',
      url: 'https://civicdb.org',
      text: `CIViC has no variant named ${gene} ${sub.short}.`,
    });
    return 'not found';
  }
  for (const n of nodes) {
    note(out, {
      step: '6.4',
      source: 'CIViC',
      tone: 'info',
      url: `https://civicdb.org/variants/${n.id}`,
      text: `CIViC has a record for ${gene} ${n.name}: open it and read the evidence and any oncogenicity assertion.`,
    });
  }
  return 'ok';
}

async function mavedb(f: FetchLike, gene: string, out: LookupOutcome): Promise<SourceStatus> {
  if (!gene) return 'skipped';
  const json = (await getJson(f, API.mavedb, postJson({ text: gene }))) as {
    scoreSets?: { urn: string; title: string; targetGenes?: { name?: string }[] }[];
  };
  const sets = (json?.scoreSets ?? []).filter(
    (s) => s.targetGenes?.some((t) => (t.name ?? '').toUpperCase().includes(gene)) || s.title.toUpperCase().includes(gene),
  );
  if (sets.length === 0) {
    note(out, {
      step: '6.7',
      source: 'MaveDB',
      tone: 'info',
      url: 'https://www.mavedb.org',
      text: `MaveDB has no score sets for ${gene}.`,
    });
    return 'not found';
  }
  for (const s of sets.slice(0, 5)) {
    note(out, {
      step: '6.7',
      source: 'MaveDB',
      tone: 'info',
      url: `https://www.mavedb.org/score-sets/${s.urn}`,
      text: `MaveDB score set: ${s.title}. Open it to see whether residue-level data cover this change.`,
    });
  }
  if (sets.length > 5)
    note(out, { step: '6.7', source: 'MaveDB', tone: 'info', text: `…and ${sets.length - 5} more score sets for ${gene}.` });
  return 'ok';
}

// TODO(clinical-review): gene role taken from OncoKB's public cancer gene list ("geneType").
// ONCOGENE → oncogene, TSG → TSG, ONCOGENE_AND_TSG → both; anything else → unknown.
const ONCOKB_ROLE: Record<string, GeneRole> = { ONCOGENE: 'oncogene', TSG: 'TSG', ONCOGENE_AND_TSG: 'both' };

async function oncokbGeneRole(f: FetchLike, gene: string, transcript: string, out: LookupOutcome): Promise<SourceStatus> {
  if (!gene) return 'skipped';
  const list = (await getJson(f, API.oncokbGenes)) as { hugoSymbol: string; geneType?: string; grch38RefSeq?: string }[];
  const hit = list.find((g) => g.hugoSymbol.toUpperCase() === gene);
  const url = `https://www.oncokb.org/gene/${encodeURIComponent(gene)}`;
  if (!hit) {
    note(out, {
      step: '6.2',
      source: 'OncoKB gene list',
      tone: 'info',
      url,
      text: `${gene} is not in OncoKB's cancer gene list, so its role (oncogene / tumour suppressor) is unknown.`,
    });
    out.suggestions.push(
      suggestion({
        step: '6.2',
        field: 'Gene role',
        value: 'unknown',
        detail: 'Not in the OncoKB cancer gene list.',
        source: 'OncoKB gene list',
        url,
        target: { kind: 'geneRole', role: 'unknown', oncokbType: 'not listed' },
      }),
    );
    return 'not found';
  }
  const type = hit.geneType ?? 'unknown';
  const role = ONCOKB_ROLE[type] ?? 'unknown';
  out.suggestions.push(
    suggestion({
      step: '6.2',
      field: 'Gene role',
      value: role,
      detail: `OncoKB gene type: ${type.replace(/_/g, ' ').toLowerCase()}.`,
      source: 'OncoKB gene list',
      url,
      target: { kind: 'geneRole', role, oncokbType: type },
    }),
  );
  if (hit.grch38RefSeq && hit.grch38RefSeq.split('.')[0] !== transcript.split('.')[0]) {
    note(out, {
      step: '6.2',
      source: 'OncoKB gene list',
      tone: 'caution',
      url,
      text: `OncoKB uses ${hit.grch38RefSeq} for ${gene}, not ${transcript}. Residue numbers on other sites may refer to that transcript.`,
    });
  }
  return 'ok';
}

// --------------------------------------------------------------------------- prior classifications (OS1 / OM4)
// Shown as suggestions only: the user decides whether OS1 or OM4 applies (decision 2026-12-15).

async function clinvarResidue(
  f: FetchLike,
  gene: string,
  transcript: string,
  sub: ProteinSubstitution | null,
  out: LookupOutcome,
): Promise<SourceStatus> {
  if (!gene || !sub || sub.altAa === sub.refAa || sub.altAa === '*') return 'skipped';
  // A wildcard (V600*) is cut off by ClinVar for busy residues, so every possible change is listed.
  const alts = [...AMINO_ACIDS].filter((a) => a !== sub.refAa).map((a) => `${sub.refAa}${sub.pos}${a}`);
  const term = `${gene}[gene] AND (${alts.join(' OR ')})`;
  const search = (await getJson(f, `${API.eutils}/esearch.fcgi?db=clinvar&retmode=json&retmax=200&term=${encodeURIComponent(term)}`)) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = search?.esearchresult?.idlist ?? [];
  if (ids.length === 0) return 'not found';
  const sum = (await getJson(f, `${API.eutils}/esummary.fcgi?db=clinvar&retmode=json&id=${ids.join(',')}`)) as {
    result?: Record<string, ClinvarSummary> & { uids?: string[] };
  };
  const r = sum?.result;
  let found = 0;
  for (const uid of r?.uids ?? []) {
    const rec = r![uid] as ClinvarSummary;
    const cls = rec?.oncogenicity_classification?.description ?? '';
    if (!rec || !isOncogenicClass(cls)) continue;
    const m = clinvarResidueMatch(rec.title, transcript, sub);
    if (!m) continue;
    found++;
    const same = m.altAa === sub.altAa;
    out.suggestions.push(
      suggestion({
        step: '6.4',
        field: same ? 'Same change classified (ClinVar)' : 'Same residue classified (ClinVar)',
        value: `${gene} ${m.short}: ${cls}`,
        detail: `${rec.title}. ${rec.oncogenicity_classification?.review_status ?? ''}; ${rec.accession}.`,
        source: 'ClinVar (same residue)',
        url: `https://www.ncbi.nlm.nih.gov/clinvar/variation/${rec.uid}/`,
        target: {
          kind: 'priorClassification',
          scope: same ? 'same change' : 'same residue',
          db: 'ClinVar',
          gene,
          variant: m.short,
          missense: m.altAa !== '*',
          classification: cls,
          status: rec.oncogenicity_classification?.review_status ?? '',
          ref: rec.accession,
        },
      }),
    );
  }
  return found > 0 ? 'ok' : 'not found';
}

const CIVIC_ASSERTIONS = `{ assertions(assertionType: ONCOGENIC, first: 500) { nodes { id name significance status
  molecularProfile { variants { name feature { name } } } } } }`;

// User's decision 2026-12-15: Likely oncogenic is suggested too; submitted (not yet accepted) assertions are shown, labelled.
const CIVIC_CLASS: Record<string, string> = { ONCOGENIC: 'Oncogenic', LIKELY_ONCOGENIC: 'Likely oncogenic' };

async function civicAssertions(f: FetchLike, gene: string, sub: ProteinSubstitution | null, out: LookupOutcome): Promise<SourceStatus> {
  if (!gene || !sub) return 'skipped';
  const json = (await getJson(f, API.civic, postJson({ query: CIVIC_ASSERTIONS }))) as {
    data?: {
      assertions: {
        nodes: {
          id: number;
          name: string;
          significance: string;
          status: string;
          molecularProfile: { variants: { name: string; feature: { name: string } }[] };
        }[];
      };
    };
  };
  const nodes = json?.data?.assertions.nodes;
  if (!nodes) throw new Error('no data');
  let found = 0;
  for (const a of nodes) {
    const cls = CIVIC_CLASS[a.significance];
    if (!cls || a.status === 'REJECTED') continue;
    const vs = a.molecularProfile.variants;
    if (vs.length !== 1 || vs[0]!.feature.name.toUpperCase() !== gene) continue; // single-variant profiles only
    const theirs = parseProteinSubstitution(`p.${vs[0]!.name.trim()}`);
    if (!theirs || theirs.refAa !== sub.refAa || theirs.pos !== sub.pos) continue;
    found++;
    const same = theirs.altAa === sub.altAa;
    const status = a.status === 'ACCEPTED' ? 'accepted' : 'submitted, not yet accepted';
    out.suggestions.push(
      suggestion({
        step: '6.4',
        field: same ? 'Same change classified (CIViC)' : 'Same residue classified (CIViC)',
        value: `${gene} ${theirs.short}: ${cls}`,
        detail: `CIViC assertion ${a.name} (${status}).`,
        source: 'CIViC assertions',
        url: `https://civicdb.org/assertions/${a.id}`,
        target: {
          kind: 'priorClassification',
          scope: same ? 'same change' : 'same residue',
          db: 'CIViC',
          gene,
          variant: theirs.short,
          missense: theirs.altAa !== '*' && theirs.altAa !== theirs.refAa,
          classification: cls,
          status,
          ref: a.name,
        },
      }),
    );
  }
  if (found > 0) {
    note(out, {
      step: '6.4',
      source: 'CIViC assertions',
      tone: 'caution',
      url: 'https://civicdb.org',
      text: 'CIViC names variants by residue number without a transcript. Check that its numbering matches yours.',
    });
  }
  return found > 0 ? 'ok' : 'not found';
}
