import { useEffect, useId, useState } from 'react';
import { CalculatorPage } from './pages/CalculatorPage';
import { LinksPage } from './pages/LinksPage';
import { WizardPage } from './pages/WizardPage';
import { useCaseStore } from './store/caseStore';

const TABS = [
  { id: 'links', label: 'Variant & links' },
  { id: 'calculator', label: 'Score calculator' },
  { id: 'guided', label: 'Guided steps' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const tabFromHash = (): TabId => {
  const h = window.location.hash.replace('#', '');
  return (TABS.find((t) => t.id === h)?.id ?? 'links') as TabId;
};

export function App() {
  const label = useCaseStore((s) => s.label);
  const setLabel = useCaseStore((s) => s.setLabel);
  const reset = useCaseStore((s) => s.reset);
  const labelId = useId();
  const [tab, setTab] = useState<TabId>(tabFromHash);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = (id: TabId) => {
    setTab(id);
    if (window.location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded focus:bg-white focus:p-2">
        Skip to content
      </a>
      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-xl font-semibold">VICC Oncogenicity Tutor</h1>
            <p className="text-sm text-slate-700">Oncogenicity classification of somatic variants (ClinGen/CGC/VICC)</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor={labelId} className="block text-sm font-medium">
                Case label
              </label>
              <input
                id={labelId}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-64 max-w-full rounded border border-slate-400 px-2 py-1.5 focus-visible:outline-2 focus-visible:outline-blue-700"
              />
            </div>
            <button
              type="button"
              className="rounded border border-slate-400 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
              onClick={() => {
                if (window.confirm('Clear this case and start again? This cannot be undone.')) reset();
              }}
            >
              New case
            </button>
          </div>
        </div>
        <nav aria-label="Sections" className="mx-auto max-w-7xl px-4">
          <ul className="flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <li key={t.id}>
                <a
                  href={`#${t.id}`}
                  aria-current={tab === t.id ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    go(t.id);
                  }}
                  className={`block whitespace-nowrap border-b-4 px-4 py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-blue-700 ${
                    tab === t.id ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <p className="bg-amber-100 px-4 py-1.5 text-center text-sm font-semibold text-amber-950" role="note">
          Do not enter patient identifiers.
        </p>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-4">
        {tab === 'links' && <LinksPage onGuided={() => go('guided')} />}
        {tab === 'calculator' && <CalculatorPage />}
        {tab === 'guided' && <WizardPage />}
      </main>

      <footer className="sticky bottom-0 border-t border-slate-300 bg-white px-4 py-2 text-center text-sm text-slate-800">
        Teaching tool. Not for clinical sign-out. Final classification is made by the signing molecular pathologist.
      </footer>
    </div>
  );
}
