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
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { gene: { id: 22, variants: { nodes: [] } } } })));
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

describe('tabs', () => {
  it('opens on Variant & links and switches tabs', async () => {
    const user = userEvent.setup();
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: 'Variant & links' })).toHaveAttribute('aria-current', 'page');
    await user.click(within(nav).getByRole('link', { name: 'Score calculator' }));
    expect(screen.getByRole('heading', { name: 'Score calculator' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#calculator');
    await user.click(within(nav).getByRole('link', { name: 'Guided steps' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Check the call is real' })).toBeInTheDocument();
  });
});

describe('links page', () => {
  it('a gene alone opens gene pages, and CIViC gets its id', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText(/Enter a variant or a gene above/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Transcript and c\. change, or a gene/), 'BRAF V600E');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(screen.getByRole('heading', { name: /Sources for BRAF p\.V600E/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /OncoKB \(variant\)/ })).toHaveAttribute('href', 'https://www.oncokb.org/gene/BRAF/V600E');
    expect(screen.getByRole('link', { name: /cancerhotspots\.org/ })).toHaveAttribute('href', 'https://www.cancerhotspots.org/#/residue/BRAF/V600');
    expect(screen.getByRole('link', { name: /gnomAD/ })).toHaveAttribute('href', 'https://gnomad.broadinstitute.org/gene/BRAF?dataset=gnomad_r4');
    expect(await screen.findByRole('link', { name: /CIViC/ })).toHaveAttribute('href', 'https://civicdb.org/features/22');
    for (const a of screen.getAllByRole('link', { name: /opens in a new tab/ })) expect(a).toHaveAttribute('target', '_blank');
  });
});

describe('calculator page', () => {
  it('clicking criteria updates the score, shows exclusions and can be cleared', async () => {
    const user = userEvent.setup();
    window.location.hash = '#calculator';
    render(<App />);
    const score = screen.getByRole('complementary', { name: 'Calculated score' });
    expect(within(score).getByText('Nothing selected.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^OS3/ }));
    await user.click(screen.getByRole('button', { name: /^OM1/ }));
    await user.click(screen.getByRole('button', { name: /^OP4/ }));
    expect(screen.getByRole('button', { name: /^OS3/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(score).getAllByText('+5').length).toBeGreaterThan(0);
    expect(within(score).getByText(/OM1: because OS3 applies/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OM1/ })).toHaveTextContent(/Not counted: OM1 is not used if OS1 or OS3 applies/);

    await user.click(screen.getByRole('button', { name: /^OVS1/ }));
    expect(within(score).getAllByText('Oncogenic')[0]).toHaveClass('text-lg');

    await user.click(screen.getByRole('button', { name: /^OP1/ }));
    await user.click(screen.getByRole('button', { name: /^SBP1/ }));
    expect(within(score).getByRole('alert')).toHaveTextContent(/OP1 and SBP1 contradict/);

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(within(score).getByText('Nothing selected.')).toBeInTheDocument();
  });

  it('copies the criteria met in the guided steps', async () => {
    const user = userEvent.setup();
    useCaseStore.getState().update((d) => {
      d.population.gnomadStatus = 'absent';
    });
    window.location.hash = '#calculator';
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Copy from guided steps' }));
    expect(screen.getByRole('button', { name: /^OP4/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
