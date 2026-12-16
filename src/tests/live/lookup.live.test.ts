// @vitest-environment node
// Calls the real APIs. Run with `npm run test:live` to check the sources still answer as expected.
import { resolveProtein } from '../../lookup/resolveProtein';
import { runLookup } from '../../lookup/runLookup';

const timeout = 240_000;

it('MSH2 missense (plus strand)', async () => {
  const o = await runLookup('NM_000251.3 c.2027C>T p.Ser676Leu');
  expect(o.error).toBeNull();
  expect(o.identity?.grch38).toEqual({ chrom: '2', pos: 47476388, ref: 'C', alt: 'T' });
  expect(o.identity?.grch37).toEqual({ chrom: '2', pos: 47703527, ref: 'C', alt: 'T' });
  expect(o.suggestions.find((s) => s.id === 'clinvar')?.value).toContain('VCV000433893');
}, timeout);

it('TP53 P72R (minus strand, common)', async () => {
  const o = await runLookup('NM_000546.6 c.215C>G');
  expect(o.identity?.grch38).toEqual({ chrom: '17', pos: 7676154, ref: 'G', alt: 'C' });
  const g = o.suggestions.find((s) => s.id === 'gnomad');
  expect(g?.target).toMatchObject({ absent: false });
}, timeout);

it('BRCA1 c.5266dup (minus strand insertion in a repeat, left-aligned)', async () => {
  const o = await runLookup('NM_007294.4:c.5266dup');
  expect(o.identity?.grch38).toEqual({ chrom: '17', pos: 43057062, ref: 'T', alt: 'TG' });
  expect(o.suggestions.find((s) => s.id === 'gnomad')?.target).toMatchObject({ absent: false });
}, timeout);

it('BRAF V600E hotspot counts', async () => {
  const o = await runLookup('NM_004333.6:c.1799T>A');
  expect(o.suggestions.find((s) => s.id === 'hotspotCounts')?.target).toMatchObject({ kind: 'hotspotCounts' });
}, timeout);

it('gene + protein change: BRAF V600E and EGFR L858R land on MANE Select', async () => {
  const braf = await resolveProtein('BRAF', 'p.V600E');
  expect(braf.ok && braf.options.map((o) => o.query)).toEqual(['NM_004333.6 c.1799T>A p.Val600Glu']);
  const egfr = await resolveProtein('EGFR', 'p.L858R');
  expect(egfr.ok && egfr.options.map((o) => o.query)).toEqual(['NM_005228.5 c.2573T>G p.Leu858Arg']);
}, timeout);

it('earlier classifications for KRAS G12C (ClinVar + CIViC)', async () => {
  const o = await runLookup('NM_004985.5 c.34G>T');
  const priors = o.suggestions.filter((s) => s.target.kind === 'priorClassification');
  console.log(priors.map((s) => `${s.source}: ${s.value} [${s.target.kind === 'priorClassification' ? s.target.scope : ''}]`).join('\n'));
  expect(priors.some((s) => s.target.kind === 'priorClassification' && s.target.scope === 'same change')).toBe(true);
  expect(priors.some((s) => s.target.kind === 'priorClassification' && s.target.scope === 'same residue')).toBe(true);
}, timeout);
