// Canned API answers for MSH2 NM_000251.3:c.2027C>T (shapes copied from real responses, 2026-12-14).
import type { FetchLike } from '../../lookup/types';

export type Route = [RegExp, (url: string, init?: RequestInit) => Response];

export function mockFetch(routes: Route[]): FetchLike {
  return async (url, init) => {
    const hit = routes.find(([re]) => re.test(url));
    return hit ? hit[1](url, init) : new Response('not found', { status: 404 });
  };
}

const tc = (extra: object = {}) => ({
  transcript_id: 'NM_000251.3',
  gene_symbol: 'MSH2',
  consequence_terms: ['missense_variant'],
  hgvsc: 'NM_000251.3:c.2027C>T',
  hgvsp: 'NP_000242.1:p.Ser676Leu',
  protein_start: 676,
  amino_acids: 'S/L',
  ...extra,
});

const vep = (start: number, extra: object = {}) => [
  {
    seq_region_name: '2',
    start,
    end: start,
    strand: 1,
    allele_string: 'C/T',
    transcript_consequences: [tc(extra), { transcript_id: 'NM_001258281.1', gene_symbol: 'MSH2', consequence_terms: ['missense_variant'] }],
  },
];

const sequence = Array.from({ length: 934 }, (_, i) => (i === 675 ? 'S' : 'A')).join('');

// Invented for tests (not real CIViC assertions): same change, same residue, other gene, rejected, multi-variant.
const civicAssertionNodes = [
  {
    id: 9001,
    name: 'AID9001',
    significance: 'ONCOGENIC',
    status: 'SUBMITTED',
    molecularProfile: { variants: [{ name: ' S676L', feature: { name: 'MSH2' } }] },
  },
  {
    id: 9002,
    name: 'AID9002',
    significance: 'LIKELY_ONCOGENIC',
    status: 'ACCEPTED',
    molecularProfile: { variants: [{ name: 'Ser676Trp', feature: { name: 'MSH2' } }] },
  },
  {
    id: 9003,
    name: 'AID9003',
    significance: 'ONCOGENIC',
    status: 'ACCEPTED',
    molecularProfile: { variants: [{ name: 'S676L', feature: { name: 'MLH1' } }] },
  },
  {
    id: 9004,
    name: 'AID9004',
    significance: 'ONCOGENIC',
    status: 'REJECTED',
    molecularProfile: { variants: [{ name: 'S676A', feature: { name: 'MSH2' } }] },
  },
  {
    id: 9005,
    name: 'AID9005',
    significance: 'LIKELY_BENIGN',
    status: 'ACCEPTED',
    molecularProfile: { variants: [{ name: 'S676T', feature: { name: 'MSH2' } }] },
  },
  {
    id: 9006,
    name: 'AID9006',
    significance: 'ONCOGENIC',
    status: 'ACCEPTED',
    molecularProfile: {
      variants: [
        { name: 'S676L', feature: { name: 'MSH2' } },
        { name: 'G322D', feature: { name: 'MSH2' } },
      ],
    },
  },
  {
    id: 9007,
    name: 'AID9007',
    significance: 'ONCOGENIC',
    status: 'ACCEPTED',
    molecularProfile: { variants: [{ name: 'Fusion', feature: { name: 'MSH2::X' } }] },
  },
];

export const msh2Routes = (): Route[] => [
  [/^https:\/\/grch37\.rest\.ensembl\.org\/sequence/, () => new Response('C')],
  [/^https:\/\/grch37\.rest\.ensembl\.org\/vep/, () => Response.json(vep(47703527))],
  [/^https:\/\/rest\.ensembl\.org\/sequence/, () => new Response('C')],
  [
    /^https:\/\/rest\.ensembl\.org\/vep.*AlphaMissense/,
    () =>
      Response.json(
        vep(47476388, {
          alphamissense: { am_class: 'likely_pathogenic', am_pathogenicity: 0.9987 },
          cadd_phred: 33,
          spliceai: { DS_AG: 0, DS_AL: 0.01, DS_DG: 0, DS_DL: 0 },
        }),
      ),
  ],
  [/^https:\/\/rest\.ensembl\.org\/vep/, () => Response.json(vep(47476388))],
  [/myvariant\.info/, () => Response.json({ dbnsfp: { revel: { score: [0.954, 0.954, 0.954] } } })],
  [/gnomad/, () => Response.json({ errors: [{ message: 'Variant not found' }], data: { variant: null } })],
  [/esearch/, () => Response.json({ esearchresult: { idlist: ['2692222', '433893'] } })],
  [
    /esummary/,
    () =>
      Response.json({
        result: {
          uids: ['2692222', '433893', '999001'],
          '2692222': {
            uid: '2692222',
            title: 'NM_000251.3(MSH2):c.2005+22C>T',
            accession: 'VCV002692222',
            germline_classification: { description: 'Likely benign' },
          },
          '433893': {
            uid: '433893',
            title: 'NM_000251.3(MSH2):c.2027C>T (p.Ser676Leu)',
            accession: 'VCV000433893',
            germline_classification: { description: 'Likely pathogenic', review_status: 'criteria provided, single submitter' },
          },
          // Invented for tests: another change at the same residue with an oncogenicity classification.
          '999001': {
            uid: '999001',
            title: 'NM_000251.3(MSH2):c.2026T>C (p.Ser676Pro)',
            accession: 'VCV000999001',
            oncogenicity_classification: { description: 'Likely oncogenic', review_status: 'criteria provided, single submitter' },
          },
        },
      }),
  ],
  [
    /rest\.uniprot\.org/,
    () =>
      Response.json({
        results: [
          {
            primaryAccession: 'P43246',
            sequence: { value: sequence },
            features: [
              { type: 'Binding site', location: { start: { value: 669 }, end: { value: 676 } } },
              { type: 'Region', description: 'Interaction with EXO1', location: { start: { value: 601 }, end: { value: 671 } } },
            ],
          },
        ],
      }),
  ],
  [/cancerhotspots/, () => Response.json([{ residue: 'E580', tumorCount: 6, variantAminoAcid: { '*': 6 } }])],
  [
    /civicdb/,
    (_url, init) =>
      String(init?.body).includes('assertions')
        ? Response.json({ data: { assertions: { nodes: civicAssertionNodes } } })
        : Response.json({ data: { gene: { variants: { nodes: [] } } } }),
  ],
  [/oncokb\.org\/api/, () => Response.json([{ hugoSymbol: 'MSH2', geneType: 'TSG', grch38RefSeq: 'NM_000251.3' }])],
  [
    /mavedb/,
    () =>
      Response.json({ scoreSets: [{ urn: 'urn:mavedb:00000050-a-1', title: 'MSH2 LOF scores (HAP1)', targetGenes: [{ name: 'MSH2' }] }] }),
  ],
];
