// Order and grouping of the sources on the "Variant & links" page.
import type { ResourceId } from '../engine/links';

export const LINK_GROUPS: { title: string; ids: ResourceId[] }[] = [
  { title: 'Variant and population', ids: ['gnomad', 'genebe', 'spliceai', 'ucsc'] },
  { title: 'Is this variant already known?', ids: ['oncokbVariant', 'clinvar', 'civic', 'litvar2'] },
  { title: 'Hotspots', ids: ['cancerhotspots', 'cosmic'] },
  { title: 'Gene and protein', ids: ['oncokbGene', 'clingen', 'uniprot', 'mavedb'] },
];
