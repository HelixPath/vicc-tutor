// Parse what a resident pastes, e.g. "NM_000251.3 c.2027C>T p.Ser676Leu",
// "NM_000251.3(MSH2):c.2027C>T (p.Ser676Leu)" or "MSH2 NM_000251.3:c.2027C>T". Formats only.

export interface ParsedQuery {
  transcript: string;
  cDot: string;
  /** As typed, '' if absent. */
  pDot: string;
  /** Gene symbol if one was typed, '' otherwise. */
  gene: string;
}

export type ParseResult = { ok: true; value: ParsedQuery } | { ok: false; error: string };

const TRANSCRIPT = /\b(NM_\d+\.\d+)\b/i;
const CDOT = /(?:^|[\s:])(c\.[^\s()]+)/;
const PDOT = /\bp\.(\([^\s)]+\)|[^\s()]+)/;
const GENE_IN_PARENS = /NM_\d+\.\d+\(([A-Za-z0-9-]+)\)/i;

export function parseQuery(input: string): ParseResult {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Paste a transcript and c. change, e.g. NM_000251.3 c.2027C>T p.Ser676Leu' };
  const tx = TRANSCRIPT.exec(text);
  if (!tx) return { ok: false, error: 'No RefSeq transcript with version found (e.g. NM_000251.3).' };
  const c = CDOT.exec(text);
  if (!c) return { ok: false, error: 'No c. change found (e.g. c.2027C>T).' };
  const p = PDOT.exec(text);
  let gene = GENE_IN_PARENS.exec(text)?.[1] ?? '';
  if (!gene) {
    // A leading bare gene symbol, e.g. "MSH2 NM_000251.3 c.2027C>T".
    const first = text.split(/\s+/)[0] ?? '';
    if (/^[A-Z][A-Z0-9-]{1,14}$/.test(first) && !TRANSCRIPT.test(first)) gene = first;
  }
  return {
    ok: true,
    value: {
      transcript: tx[1]!.toUpperCase(),
      cDot: c[1]!,
      pDot: p ? `p.${p[1]}` : '',
      gene: gene.toUpperCase(),
    },
  };
}

const AA3: Record<string, string> = {
  Ala: 'A', Arg: 'R', Asn: 'N', Asp: 'D', Cys: 'C', Gln: 'Q', Glu: 'E', Gly: 'G', His: 'H', Ile: 'I',
  Leu: 'L', Lys: 'K', Met: 'M', Phe: 'F', Pro: 'P', Ser: 'S', Thr: 'T', Trp: 'W', Tyr: 'Y', Val: 'V',
  Ter: '*', Sec: 'U',
};

export interface ProteinSubstitution {
  refAa: string;
  pos: number;
  /** One letter, '*' for stop. */
  altAa: string;
  /** e.g. "S676L". */
  short: string;
}

/** Simple substitutions only (missense / nonsense / synonymous); null for anything else. */
export function parseProteinSubstitution(pDot: string): ProteinSubstitution | null {
  const body = pDot.trim().replace(/^.*?p\./, '').replace(/^\((.*)\)$/, '$1');
  const m = /^([A-Z][a-z]{2}|[A-Z*])(\d+)([A-Z][a-z]{2}|[A-Z*=])$/.exec(body);
  if (!m) return null;
  const one = (s: string) => (s.length === 3 ? AA3[s] : s);
  const refAa = one(m[1]!);
  let altAa = one(m[3]!);
  if (!refAa || !altAa) return null;
  if (altAa === '=') altAa = refAa;
  const pos = Number(m[2]);
  return { refAa, pos, altAa, short: `${refAa}${pos}${altAa}` };
}

/** Residue number of the first changed amino acid for any p. notation (e.g. p.Arg100fs → 100). */
export function proteinPosition(pDot: string): number | null {
  const m = /p\.\(?[A-Z][a-z]{0,2}(\d+)/.exec(pDot);
  return m ? Number(m[1]) : null;
}
