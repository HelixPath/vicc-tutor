import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { useCaseStore } from '../store/caseStore';

beforeEach(() => {
  localStorage.clear();
  useCaseStore.getState().reset();
});

describe('wizard', () => {
  it('shows the identifier notice and the teaching disclaimer', () => {
    render(<App />);
    expect(screen.getByText('Do not enter patient identifiers.')).toBeInTheDocument();
    expect(screen.getByText(/Teaching tool\. Not for clinical sign-out\./)).toBeInTheDocument();
  });

  it('navigates with Next / Back and the step list', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: 'Check the call is real' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Decode the variant' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Check the call is real' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'SOP steps' });
    await user.click(within(nav).getByRole('button', { name: /6\.9/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Score and classify' })).toBeInTheDocument();
  });

  it('chips light up live as data is entered (population step)', async () => {
    const user = userEvent.setup();
    useCaseStore.getState().setStep(2); // 6.3
    render(<App />);
    expect(screen.getByRole('button', { name: /OP4 \+1, not met/ })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('gnomAD status'), 'absent');
    expect(screen.getByRole('button', { name: /OP4 \+1, applied/ })).toBeInTheDocument();
    // MAF input is greyed out when absent
    expect(screen.getByLabelText(/Highest population MAF/)).toBeDisabled();
  });

  it('greys out bona fide TSG for a missense variant and explains why', async () => {
    const user = userEvent.setup();
    useCaseStore.getState().setStep(1);
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Variant type'), 'missense');
    expect(screen.getByText(/Not applicable: variant is missense/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Bona fide tumour suppressor gene/ })).toBeDisabled();
  });

  it('validates the transcript format inline', async () => {
    const user = userEvent.setup();
    useCaseStore.getState().setStep(1);
    render(<App />);
    await user.type(screen.getByLabelText('Transcript'), 'NM_000251');
    expect(screen.getByText(/Expected a RefSeq transcript with version/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Transcript'), '.3');
    expect(screen.queryByText(/Expected a RefSeq transcript with version/)).not.toBeInTheDocument();
  });

  it('number fields reject out-of-range values without passing them to the engine', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/^VAF/), '150');
    expect(screen.getByText('Must be at most 100.')).toBeInTheDocument();
    expect(useCaseStore.getState().evidence.callQuality.vaf).toBe(15);
  });

  it('hotspot step shows the branch taken and updates the score', async () => {
    const user = userEvent.setup();
    useCaseStore.getState().setStep(4); // 6.5
    render(<App />);
    await user.type(screen.getByLabelText('Tumours with a change at this residue'), '50');
    await user.type(screen.getByLabelText('Tumours with this exact change'), '10');
    expect(screen.getByText(/OS3 branch/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /OS3 \+4, applied/ })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Tumours with a change at this residue'));
    await user.type(screen.getByLabelText('Tumours with a change at this residue'), '49');
    expect(screen.getByText(/OM3 branch/)).toBeInTheDocument();
  });

  it('score step shows the summary line', () => {
    useCaseStore.getState().update((d) => {
      d.variant.variantType = 'missense';
      d.hotspot.tumoursAtResidue = 60;
      d.hotspot.tumoursWithExactChange = 20;
    });
    useCaseStore.getState().setStep(8);
    render(<App />);
    expect(screen.getByText('Total +4 → Variant of uncertain significance (VUS) (band 0 to 5).')).toBeInTheDocument();
  });
});
