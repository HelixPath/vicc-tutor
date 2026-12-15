import { useId, useState } from 'react';
import { useCaseStore } from '../store/caseStore';
import type { Coords, SourceStatus } from '../lookup/types';

const STATUS_STYLE: Record<SourceStatus, string> = {
  ok: 'bg-green-100 text-green-900',
  'not found': 'bg-slate-100 text-slate-800',
  failed: 'bg-red-100 text-red-900',
  skipped: 'bg-slate-100 text-slate-600',
};

const fmt = (c: Coords | null) => (c ? `chr${c.chrom}:${c.pos} ${c.ref}>${c.alt}` : 'not resolved');

export function LookupBar() {
  const lookup = useCaseStore((s) => s.lookup);
  const run = useCaseStore((s) => s.runLookup);
  const [text, setText] = useState(lookup.query);
  const id = useId();
  const running = lookup.status === 'running';
  const pending = lookup.suggestions.filter((s) => s.status === 'pending').length;

  return (
    <section className="rounded-lg border border-slate-300 bg-white p-4" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-lg font-semibold">
        Look up a variant online
      </h2>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!running) void run(text);
        }}
      >
        <div className="min-w-64 flex-1">
          <label htmlFor={id} className="block text-sm font-medium">
            Transcript, c. change and (optional) p. change
          </label>
          <input
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="NM_000251.3 c.2027C>T p.Ser676Leu"
            className="mt-1 block w-full rounded border border-slate-400 px-3 py-2 font-mono text-base focus-visible:outline-2 focus-visible:outline-blue-700"
          />
        </div>
        <button
          type="submit"
          disabled={running || !text.trim()}
          className="rounded bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-40"
        >
          {running ? 'Looking up…' : 'Look up'}
        </button>
      </form>
      <p className="mt-1 text-xs text-slate-600">
        Fills in gene, HGVS and position (replacing what is there). Other data appear as suggestions in each step: nothing is
        scored until you accept it.
      </p>

      <div aria-live="polite">
        {running && <p className="mt-2 text-sm">Asking Ensembl, gnomAD, ClinVar, UniProt and others… this can take up to a minute.</p>}
        {lookup.status === 'done' && lookup.error && (
          <p className="mt-2 rounded bg-red-50 p-2 text-sm font-medium text-red-800" role="alert">
            {lookup.error}
          </p>
        )}
        {lookup.status === 'done' && lookup.identity && (
          <div className="mt-3 space-y-2 text-sm">
            <p>
              <span className="font-semibold">{lookup.identity.gene}</span> {lookup.identity.transcript}:{lookup.identity.cDot}{' '}
              {lookup.identity.pDot && `(${lookup.identity.pDot})`} · GRCh38 {fmt(lookup.identity.grch38)} · GRCh37{' '}
              {fmt(lookup.identity.grch37)}
            </p>
            <p>
              Looked up {lookup.fetchedOn}. {pending > 0 ? `${pending} suggestion${pending === 1 ? '' : 's'} waiting in the steps below.` : 'No suggestions waiting.'}
            </p>
            <ul className="flex flex-wrap gap-1.5" aria-label="Sources">
              {Object.entries(lookup.sources).map(([name, st]) => (
                <li key={name} className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[st]}`}>
                  {name}: {st}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
