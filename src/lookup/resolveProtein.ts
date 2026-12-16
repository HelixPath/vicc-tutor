// Gene + protein change (e.g. "BRAF V600E") → transcript + c. change, so the full lookup can run.
// The protein change is read on Ensembl's canonical protein for the gene (normally the MANE Select
// one); every DNA change that gives it is listed, and each is named on the MANE Select RefSeq
// transcript. Looking up "BRAF:p.V600E" by gene name instead can land on several positions (other
// transcripts number residues differently), so it is not used.

import { parseProteinSubstitution } from './parse';
import { shortHgvsp, type VepRecord } from './interpret';
import { API, getJson, vepUrl } from './runLookup';
import type { FetchLike } from './types';

export interface ProteinOption {
  /** Ready for the full lookup, e.g. "NM_004333.6 c.1799T>A p.Val600Glu". */
  query: string;
  transcript: string;
  cDot: string;
  pDot: string;
  hgvsg: string;
}

export type ResolveResult = { ok: true; options: ProteinOption[]; protein: string } | { ok: false; error: string };

/** The variant recoder can take close to a minute when Ensembl is busy. */
const RECODER_TIMEOUT_MS = 90_000;
const MAX_OPTIONS = 6;

interface EnsemblGene {
  Transcript?: { id: string; is_canonical?: number; Translation?: { id: string } }[];
}

const bodyError = (e: unknown) => (e as { body?: { error?: string } }).body?.error;

export async function resolveProtein(gene: string, pDot: string, f: FetchLike = fetch): Promise<ResolveResult> {
  const sym = gene.toUpperCase();
  const change = pDot.startsWith('p.') ? pDot : `p.${pDot}`;
  const wanted = parseProteinSubstitution(change);

  // 1. Canonical protein of the gene.
  let protein: string | undefined;
  try {
    const g = (await getJson(
      f,
      `${API.vep38}/lookup/symbol/homo_sapiens/${encodeURIComponent(sym)}?content-type=application/json&expand=1`,
    )) as EnsemblGene;
    protein = g?.Transcript?.find((t) => t.is_canonical === 1)?.Translation?.id;
  } catch (e) {
    if (bodyError(e)) return { ok: false, error: `Ensembl does not know a human gene called ${sym}.` };
    return { ok: false, error: `Ensembl did not answer (${e instanceof Error ? e.message : 'network error'}). Try again in a minute.` };
  }
  if (!protein) return { ok: false, error: `Ensembl has no canonical protein for ${sym}. Enter the transcript and c. change instead.` };

  // 2. Every genomic change that gives this protein change.
  let hgvsgs: string[];
  try {
    const rec = (await getJson(
      f,
      `${API.vep38}/variant_recoder/human/${encodeURIComponent(`${protein}:${change}`)}?content-type=application/json&fields=hgvsg`,
      undefined,
      false,
      RECODER_TIMEOUT_MS,
    )) as Record<string, { hgvsg?: string[] } | string[]>[];
    const all = (Array.isArray(rec) ? rec : []).flatMap((item) =>
      Object.values(item).flatMap((v) => (v && !Array.isArray(v) && Array.isArray(v.hgvsg) ? v.hgvsg : [])),
    );
    hgvsgs = [...new Set(all.filter((h) => h.startsWith('NC_')))];
  } catch (e) {
    const msg = bodyError(e);
    if (msg) return { ok: false, error: `Ensembl could not read ${sym} ${change} on its canonical protein (${protein}): ${msg}` };
    return { ok: false, error: `Ensembl did not answer (${e instanceof Error ? e.message : 'network error'}). Try again in a minute.` };
  }
  if (hgvsgs.length === 0)
    return { ok: false, error: `Ensembl found no DNA change that gives ${sym} ${change}. Check the residue number and amino acids.` };

  // 3. Name each on the MANE Select RefSeq transcript, and check the protein change is the one asked for.
  const options: ProteinOption[] = [];
  const failures: string[] = [];
  for (const hgvsg of hgvsgs.slice(0, MAX_OPTIONS)) {
    try {
      const json = (await getJson(f, vepUrl(API.vep38, hgvsg, '&mane=1'))) as VepRecord[];
      const tc = json?.[0]?.transcript_consequences?.find(
        (t) => t.mane_select && t.transcript_id.startsWith('NM_') && (t.gene_symbol ?? '').toUpperCase() === sym,
      );
      if (!tc?.hgvsc) continue;
      const p = shortHgvsp(tc.hgvsp);
      const got = parseProteinSubstitution(p);
      if (wanted && got && got.short !== wanted.short) continue; // canonical protein and MANE Select differ
      const [transcript, cDot] = tc.hgvsc.split(':') as [string, string];
      if (!options.some((o) => o.transcript === transcript && o.cDot === cDot)) {
        options.push({ query: `${transcript} ${cDot}${p ? ` ${p}` : ''}`, transcript, cDot, pDot: p, hgvsg });
      }
    } catch {
      failures.push(hgvsg);
    }
  }
  if (options.length === 0) {
    return {
      ok: false,
      error:
        failures.length > 0
          ? 'Ensembl VEP did not answer. Try again in a minute.'
          : `${sym} ${change} could not be placed on the MANE Select transcript. Enter the transcript and c. change instead.`,
    };
  }
  return { ok: true, options, protein };
}
