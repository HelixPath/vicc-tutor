// CIViC pages are addressed by numeric id, so the links page asks the CIViC API for the ids.
import type { FetchLike } from './types';

export interface CivicIds {
  geneId?: number;
  variantId?: number;
}

const QUERY = `query($g: String!, $v: String) { gene(entrezSymbol: $g) { id variants(name: $v, first: 5) { nodes { id name } } } }`;

/** Ids for a gene and (optionally) a one-letter change such as "S676L". Never throws. */
export async function fetchCivicIds(gene: string, change: string | null, f: FetchLike = fetch): Promise<CivicIds> {
  try {
    const res = await f('https://civicdb.org/api/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { g: gene, v: change ?? '' } }),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as { data?: { gene: { id: number; variants: { nodes: { id: number; name: string }[] } } | null } };
    const g = json.data?.gene;
    if (!g) return {};
    const v = change ? g.variants.nodes.find((n) => n.name === change) : undefined;
    return { geneId: g.id, variantId: v?.id };
  } catch {
    return {};
  }
}
