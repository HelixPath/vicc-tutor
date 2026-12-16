import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { parseGeneOnly } from '../components/LookupBar';
import { useCaseStore } from '../store/caseStore';

beforeEach(() => {
  localStorage.clear();
  useCaseStore.getState().reset();
  window.location.hash = '';
  // CIViC id lookups on the links page: answer with a gene id only.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ data: { gene: { id: 22, variants: { nodes: [] } } } })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('parseGeneOnly', () => {
  it.each([
    ['MSH2', { gene: 'MSH2', pDot: '' }],
    ['braf V600E', { gene: 'BRAF', pDot: 'p.V600E' }],
    ['BRAF p.Val600Glu', { gene: 'BRAF', pDot: 'p.Val600Glu' }],
    ['TP53 p.(Arg248Gln)', { gene: 'TP53', pDot: 'p.Arg248Gln' }],
  ])('%s', (input, out) => expect(parseGeneOnly(input)).toEqual(out));
  it.each([['NM_000251.3'], ['MSH2 c.2027C>T'], ['two words here']])('rejects %s', (input) => expect(parseGeneOnly(input)).toBeNull());
});

describe('one page', () => {
  it('shows the lookup, sources, calculator and score together, with no tabs', () => {
    render(<App />);
    expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Variant or gene' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sources' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Score calculator' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Calculated score' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OS3/ })).toBeInTheDocument();
  });
});

describe('links page', () => {
  it('a gene alone opens gene pages, and CIViC gets its id', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText(/Enter a variant or a gene above/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Transcript and c\. change, or a gene/), 'BRAF V600E');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    const sources = screen.getByRole('region', { name: /Sources for BRAF p\.V600E/ });
    expect(within(sources).getByRole('link', { name: /OncoKB \(variant\)/ })).toHaveAttribute(
      'href',
      'https://www.oncokb.org/gene/BRAF/V600E',
    );
    expect(within(sources).getByRole('link', { name: /cancerhotspots\.org/ })).toHaveAttribute(
      'href',
      'https://www.cancerhotspots.org/#/residue/BRAF/V600',
    );
    expect(within(sources).getByRole('link', { name: /gnomAD/ })).toHaveAttribute(
      'href',
      'https://gnomad.broadinstitute.org/gene/BRAF?dataset=gnomad_r4',
    );
    expect(await within(sources).findByRole('link', { name: /CIViC/ })).toHaveAttribute('href', 'https://civicdb.org/features/22');
    for (const a of screen.getAllByRole('link', { name: /opens in a new tab/ })) expect(a).toHaveAttribute('target', '_blank');
  });
});

describe('calculator page', () => {
  it('clicking criteria updates the score, shows exclusions and can be cleared', async () => {
    const user = userEvent.setup();
    render(<App />);
    const score = screen.getByRole('complementary', { name: 'Calculated score' });
    expect(within(score).getByText(/Nothing selected yet/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^OS3/ }));
    await user.click(screen.getByRole('button', { name: /^OM1/ }));
    await user.click(screen.getByRole('button', { name: /^OP4/ }));
    expect(screen.getByRole('button', { name: /^OS3/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(score).getAllByText('+5').length).toBeGreaterThan(0);
    expect(within(score).getAllByText(/OM1 \(\+2\): not counted, because OS3/)[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OM1/ })).toHaveTextContent(/Not counted: OM1 is not used if OS1 or OS3 applies/);

    await user.click(screen.getByRole('button', { name: /^OVS1/ }));
    expect(within(score).getAllByText('Oncogenic')[0]).toHaveClass('text-lg');

    await user.click(screen.getByRole('button', { name: /^OP1/ }));
    await user.click(screen.getByRole('button', { name: /^SBP1/ }));
    expect(within(score).getByRole('alert')).toHaveTextContent(/OP1 and SBP1 contradict/);
    expect(within(score).getByText(/OM1 \(\+2\): not counted, because OS3 is already counted/)).toBeInTheDocument();
    expect(within(score).getByText(/^Total: /)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(within(score).getByText(/Nothing selected yet/)).toBeInTheDocument();
  });
});

describe('online lookup', () => {
  it('fills the variant, links open the variant, findings are listed and nothing is scored', async () => {
    const { mockFetch, msh2Routes } = await import('./fixtures/lookupMocks');
    vi.stubGlobal('fetch', mockFetch(msh2Routes()));
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Transcript and c\. change, or a gene/), 'NM_000251.3 c.2027C>T p.Ser676Leu');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByText('Ensembl VEP: ok')).toBeInTheDocument();
    expect(useCaseStore.getState().evidence.variant).toMatchObject({ gene: 'MSH2', pos: 47476388, ref: 'C', alt: 'T' });
    const sources = screen.getByRole('region', { name: /Sources for MSH2/ });
    expect(within(sources).getByRole('link', { name: /^gnomAD/ })).toHaveAttribute(
      'href',
      'https://gnomad.broadinstitute.org/variant/2-47476388-C-T?dataset=gnomad_r4',
    );
    const found = screen.getByRole('region', { name: /Found online/ });
    expect(within(found).getByText(/not in gnomAD v4/)).toBeInTheDocument();
    expect(within(found).getByText(/VCV000433893/)).toBeInTheDocument();
    // Criteria the SOP settles from the data are pre-selected; the rest is left to the user.
    expect(useCaseStore.getState().calcSelected).toEqual(['OP4']);
    expect(screen.getByText(/6 criteria were decided automatically/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OP4/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('Automatic: applies').length).toBe(1);
    expect(screen.getAllByText('Automatic: does not apply').length).toBe(5);
    expect(
      within(screen.getByRole('region', { name: 'Score calculator' })).getByText(/Not found in gnomAD v4 \(gnomad_r4\)\./, {
        selector: 'p',
      }),
    ).toBeInTheDocument();
    const score = screen.getByRole('complementary', { name: 'Calculated score' });
    expect(within(score).getAllByText('+1').length).toBeGreaterThan(0);
    expect(within(score).getByText(/OP4 .*\[Automatic: Not found in gnomAD/)).toBeInTheDocument();
    // Judgement criteria show the relevant facts and where to check.
    expect(screen.getAllByText('Your judgement').length).toBeGreaterThan(5);
    const calc = screen.getByRole('region', { name: 'Score calculator' });
    expect(within(calc).getAllByText(/REVEL score:/).length).toBe(2); // shown with OP1 and SBP1
    expect(within(calc).queryByText(/Gene role:/)).toBeNull(); // OVS1 and OM2 are already decided for a missense
    // Earlier classifications are suggested on OS1 / OM4 but not ticked.
    expect(within(calc).getAllByText('Suggested').length).toBe(2);
    expect(within(calc).getByText(/CIViC classifies MSH2 S676L as oncogenic \(submitted, not yet accepted\)/)).toBeInTheDocument();
    expect(within(calc).getByText(/ClinVar classifies MSH2 S676P, a different change at this residue/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OS1/ })).toHaveAttribute('aria-pressed', 'false');
    // Changing an automatic choice is marked.
    await user.click(screen.getByRole('button', { name: /^OP4/ }));
    expect(screen.getByText('Changed by you.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset to online data' }));
    expect(screen.getByRole('button', { name: /^OP4/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('a gene and protein change offers a choice when several DNA changes fit, then looks up the one picked', async () => {
    const { mockFetch, msh2Routes } = await import('./fixtures/lookupMocks');
    const mane = (hgvsc: string) => [
      {
        transcript_consequences: [
          { transcript_id: 'NM_000251.3', gene_symbol: 'MSH2', mane_select: 'E', hgvsc, hgvsp: 'NP_1:p.Ser676Leu' },
        ],
      },
    ];
    vi.stubGlobal(
      'fetch',
      mockFetch([
        [/lookup\/symbol/, () => Response.json({ Transcript: [{ id: 'ENST1', is_canonical: 1, Translation: { id: 'ENSP1' } }] })],
        [/variant_recoder/, () => Response.json([{ T: { hgvsg: ['NC_2:g.1C>T', 'NC_2:g.2C>A'] } }])],
        [/vep\/human\/hgvs\/NC_2%3Ag\.1/, () => Response.json(mane('NM_000251.3:c.2027C>T'))],
        [/vep\/human\/hgvs\/NC_2%3Ag\.2/, () => Response.json(mane('NM_000251.3:c.2028C>A'))],
        ...msh2Routes(),
      ]),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Transcript and c\. change, or a gene/), 'MSH2 S676L');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByText(/MSH2 p\.S676L can come from more than one DNA change/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'NM_000251.3 c.2027C>T p.Ser676Leu' }));
    expect(await screen.findByText('Ensembl VEP: ok')).toBeInTheDocument();
    expect(screen.getByText(/You chose this one of 2 possible DNA changes/)).toBeInTheDocument();
    expect(useCaseStore.getState().calcSelected).toEqual(['OP4']);
  });

  it('shows an error for input it cannot read', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/Transcript and c\. change, or a gene/), 'not a variant at all');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Enter a transcript with c\. change/);
  });
});
