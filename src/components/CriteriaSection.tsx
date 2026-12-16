import { AUTO_TEXT, CHECK_SOURCES } from '../content/autoText';
import { suggestedCriteria } from '../engine/autoCriteria';
import { autoFactsFrom } from '../lookup/apply';
import { CALC_TEXT } from '../content/calcText';
import { RESOURCES } from '../content/resources';
import { CLASS_BANDS } from '../engine/classify';
import { CRITERIA } from '../engine/criteria';
import { explain } from '../engine/explain';
import { formatBand, formatPoints } from '../engine/format';
import { buildLink } from '../engine/links';
import type { CriterionCode, Direction, Strength } from '../engine/types';
import { BAND_COLOUR, PointsBar } from './PointsBar';
import type { Suggestion } from '../lookup/types';
import { useCaseStore } from '../store/caseStore';

const STRENGTHS: Strength[] = ['very strong', 'strong', 'moderate', 'supporting'];
const SIDES: { dir: Direction; title: string; on: string }[] = [
  {
    dir: 'oncogenic',
    title: 'Oncogenic evidence',
    on: 'border-rose-700 bg-rose-50 ring-2 ring-rose-700',
  },
  {
    dir: 'benign',
    title: 'Benign evidence',
    on: 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700',
  },
];

/** Online findings worth seeing next to a criterion the user decides. */
const FACTS_FOR: Partial<Record<CriterionCode, (s: Suggestion) => boolean>> = {
  OVS1: (s) => s.target.kind === 'geneRole',
  OM2: (s) => s.target.kind === 'geneRole',
  OS1: (s) => s.target.kind === 'clinvar',
  OM4: (s) => s.target.kind === 'clinvar',
  OM1: (s) => s.target.kind === 'domainDescription',
  OP1: (s) => s.target.kind === 'toolScore',
  SBP1: (s) => s.target.kind === 'toolScore',
  SBP2: (s) => s.target.kind === 'toolScore' && s.target.tool === 'SpliceAI',
  OP4: (s) => s.target.kind === 'gnomad',
};

const btnCls =
  'rounded border border-slate-400 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-40';

export function CriteriaSection() {
  const selected = useCaseStore((s) => s.calcSelected);
  const auto = useCaseStore((s) => s.calcAuto);
  const toggle = useCaseStore((s) => s.toggleCriterion);
  const setSelected = useCaseStore((s) => s.setCalcSelected);
  const resetToAuto = useCaseStore((s) => s.resetToAuto);
  const variant = useCaseStore((s) => s.evidence.variant);
  const uniprotAccession = useCaseStore((s) => s.evidence.domain.uniprotAccession);
  const lookup = useCaseStore((s) => s.lookup);
  const { result: r } = explain(selected, auto);
  const excludedBy = new Map(r.excluded.map((x) => [x.code, x]));
  const autoCodes = Object.keys(auto) as CriterionCode[];
  const judgement = CRITERIA.filter((c) => !auto[c.code]).length;
  const gene = variant.gene.trim();
  const hintsFor = suggestedCriteria(autoFactsFrom(lookup));

  return (
    <section aria-labelledby="calc-h" className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="calc-h" className="mr-auto text-2xl font-semibold">
          Score calculator
        </h2>
        <button type="button" onClick={resetToAuto} disabled={autoCodes.length === 0} className={btnCls}>
          Reset to online data
        </button>
        <button type="button" onClick={() => setSelected([])} disabled={selected.length === 0} className={btnCls}>
          Clear all
        </button>
      </div>

      {gene && autoCodes.length > 0 ? (
        <div className="rounded-lg border-l-4 border-blue-700 bg-blue-50 p-4">
          <p className="text-sm text-slate-800">
            {autoCodes.length} criteria were decided automatically from the online data (looked up {lookup.fetchedOn}). The other{' '}
            {judgement} need your judgement: click the ones the evidence supports. You can change any choice.
          </p>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-400 bg-white p-4 text-slate-800">
          {gene ? `Only a gene (${gene}) was entered, so nothing could be decided automatically.` : 'No variant entered yet.'} To have the
          population, hotspot and variant-type criteria decided for you, enter a transcript and c. change (e.g. NM_000251.3 c.2027C&gt;T) in
          the box at the top. You can also click criteria yourself.
        </p>
      )}

      {SIDES.map((side) => (
        <section key={side.dir} aria-labelledby={`side-${side.dir}`} className="space-y-3">
          <h3 id={`side-${side.dir}`} className="text-lg font-semibold">
            {side.title}
          </h3>
          {STRENGTHS.map((st) => {
            const list = CRITERIA.filter((c) => c.direction === side.dir && c.strength === st);
            if (list.length === 0) return null;
            return (
              <div key={st}>
                <h4 className="mb-1 text-sm font-semibold text-slate-700">
                  {st[0]!.toUpperCase() + st.slice(1)} ({formatPoints(list[0]!.points)} each)
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {list.map((c) => {
                    const on = selected.includes(c.code);
                    const ex = excludedBy.get(c.code);
                    const a = auto[c.code];
                    const changed = a && a.met !== on;
                    const facts = gene ? lookup.suggestions.filter((s) => FACTS_FOR[c.code]?.(s)) : [];
                    const checks = gene && !a ? (CHECK_SOURCES[c.code] ?? []) : [];
                    const hints = a ? [] : (hintsFor[c.code] ?? []);
                    return (
                      <div
                        key={c.code}
                        className={`flex flex-col rounded-lg border ${on ? side.on : 'border-slate-300 bg-white'} ${a && !a.met && !on ? 'opacity-75' : ''}`}
                      >
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(c.code)}
                          className="flex min-h-11 flex-col items-start rounded-lg p-3 text-left hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        >
                          <span className="flex w-full items-center justify-between gap-2">
                            <span className="font-mono font-semibold">
                              <span aria-hidden="true">{on ? '☑' : '☐'} </span>
                              {c.code}
                            </span>
                            <span className={`tabular-nums font-semibold ${ex ? 'text-slate-400 line-through' : ''}`}>
                              {formatPoints(c.points)}
                            </span>
                          </span>
                          <span className="text-sm text-slate-800">{c.text}</span>
                          {on && ex && (
                            <span className="mt-1 text-xs font-medium text-amber-900">
                              Not counted: {ex.rule.ruleText} ({ex.rule.source})
                            </span>
                          )}
                        </button>
                        {(a || facts.length > 0 || checks.length > 0 || hints.length > 0) && (
                          <div className="space-y-1 border-t border-slate-200 px-3 py-2 text-xs">
                            {a ? (
                              <p>
                                <span
                                  className={`mr-1 rounded px-1.5 py-0.5 font-semibold ${a.met ? 'bg-green-100 text-green-900' : 'bg-slate-200 text-slate-800'}`}
                                >
                                  {a.met ? 'Automatic: applies' : 'Automatic: does not apply'}
                                </span>
                                {a.reason} <span className="text-slate-600">({a.source})</span>
                                {changed && <span className="ml-1 font-semibold text-amber-900">Changed by you.</span>}
                              </p>
                            ) : (
                              gene && <p className="font-semibold text-slate-800">Your judgement</p>
                            )}
                            {hints.length > 0 && (
                              <div className="rounded bg-sky-50 p-2">
                                <p>
                                  <span className="mr-1 rounded bg-sky-200 px-1.5 py-0.5 font-semibold text-sky-950">
                                    {AUTO_TEXT.suggestedTag}
                                  </span>
                                  {on ? '' : AUTO_TEXT.suggestedHelp}
                                </p>
                                <ul className="mt-1 space-y-1">
                                  {hints.map((h) => (
                                    <li key={h.text}>
                                      {h.text}{' '}
                                      {h.url && (
                                        <a className="text-blue-800 underline" href={h.url} target="_blank" rel="noopener noreferrer">
                                          Open record<span className="sr-only"> in {h.source} (opens in a new tab)</span>
                                        </a>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {!a &&
                              facts.map((s) => (
                                <p key={s.id} className="text-slate-700">
                                  {s.field}: <span className="font-mono">{s.value}</span>
                                </p>
                              ))}
                            {checks.length > 0 && (
                              <p className="text-slate-700">
                                Check:{' '}
                                {checks.map((id, i) => (
                                  <span key={id}>
                                    {i > 0 && ' · '}
                                    <a
                                      className="text-blue-800 underline"
                                      href={
                                        buildLink(id, {
                                          variant,
                                          uniprotAccession,
                                        }).url
                                      }
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {RESOURCES[id].name}
                                      <span className="sr-only"> (opens in a new tab)</span>
                                    </a>
                                  </span>
                                ))}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </section>
  );
}

/** The score, its class and the step-by-step explanation. */
export function ScorePanel() {
  const selected = useCaseStore((s) => s.calcSelected);
  const auto = useCaseStore((s) => s.calcAuto);
  const { result: r, steps } = explain(selected, auto);
  return (
    <aside aria-label="Calculated score">
      <div className="space-y-3 rounded-lg border border-slate-300 bg-white p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <p aria-live="polite">
          <span className="text-4xl font-bold tabular-nums">{formatPoints(r.total)}</span>
          <span className="sr-only"> points, </span>
          <span className={`mt-1 block rounded px-2 py-1 text-lg font-semibold ${BAND_COLOUR[r.band.className]}`}>{r.band.label}</span>
        </p>
        <PointsBar total={r.total} />
        <section aria-labelledby="how-h" className="border-t border-slate-300 pt-3">
          <h3 id="how-h" className="font-semibold">
            How this score was calculated
          </h3>
          <ol className="mt-2 space-y-3">
            {steps.map((st, i) => (
              <li key={st.title}>
                <p className="text-sm font-semibold">
                  {i + 1}. {st.title}
                </p>
                <ul className="mt-1 space-y-1 text-sm">
                  {st.lines.map((l) => (
                    <li
                      key={l.text}
                      className={
                        l.tone === 'excluded'
                          ? 'rounded bg-amber-50 px-2 py-1 text-amber-950'
                          : l.tone === 'warning'
                            ? 'rounded bg-amber-100 px-2 py-1 font-medium text-amber-950'
                            : 'text-slate-900'
                      }
                      role={l.tone === 'warning' ? 'alert' : undefined}
                    >
                      {l.tone === 'counted' && <span aria-hidden="true">✓ </span>}
                      {l.tone === 'excluded' && <span aria-hidden="true">✗ </span>}
                      {l.text}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">The method in general</summary>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {CALC_TEXT.method.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ol>
        </details>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Class bands</summary>
          <ul className="mt-1">
            {CLASS_BANDS.map((b) => (
              <li key={b.className} className="flex justify-between">
                <span>{b.label}</span>
                <span className="tabular-nums">{formatBand(b)}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </aside>
  );
}
