import { useId, useState } from 'react';
import { parseQuery } from '../lookup/parse';
import { useCaseStore } from '../store/caseStore';
import type { Coords, SourceStatus } from '../lookup/types';

const STATUS_STYLE: Record<SourceStatus, string> = {
  ok: 'bg-green-100 text-green-900',
  'not found': 'bg-slate-100 text-slate-800',
  failed: 'bg-red-100 text-red-900',
  skipped: 'bg-slate-100 text-slate-600',
};

/** "MSH2", "BRAF V600E", "BRAF p.Val600Glu" → gene and p. change. Formats only. */
export function parseGeneOnly(input: string): { gene: string; pDot: string } | null {
  const m = /^\s*([A-Za-z][A-Za-z0-9-]{1,14})(?:\s+(?:p\.)?\(?((?:[A-Z][a-z]{2}|[A-Z])\d+(?:[A-Z][a-z]{2}|[A-Z*=]))\)?)?\s*$/.exec(input);
  if (!m || /^NM_/i.test(m[1]!)) return null;
  return { gene: m[1]!.toUpperCase(), pDot: m[2] ? `p.${m[2]}` : '' };
}

const fmt = (c: Coords | null) => (c ? `chr${c.chrom}:${c.pos} ${c.ref}>${c.alt}` : 'not resolved');

export function LookupBar() {
  const lookup = useCaseStore((s) => s.lookup);
  const run = useCaseStore((s) => s.runLookup);
  const setGeneOnly = useCaseStore((s) => s.setGeneOnly);
  const runProtein = useCaseStore((s) => s.runProteinLookup);
  const [text, setText] = useState(lookup.query);
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = () => {
    setLocalError(null);
    if (parseQuery(text).ok) {
      void run(text);
      return;
    }
    const g = parseGeneOnly(text);
    if (g?.pDot) void runProtein(g.gene, g.pDot);
    else if (g) setGeneOnly(g.gene, '');
    else setLocalError('Enter a transcript with c. change (NM_000251.3 c.2027C>T), a gene (MSH2), or a gene and change (BRAF V600E).');
  };
  const id = useId();
  const running = lookup.status === 'running';

  return (
    <section className="rounded-lg border border-slate-300 bg-white p-4" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-lg font-semibold">
        Variant or gene
      </h2>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!running) submit();
        }}
      >
        <div className="min-w-64 flex-1">
          <label htmlFor={id} className="block text-sm font-medium">
            Transcript and c. change, or a gene symbol
          </label>
          <input
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="NM_000251.3 c.2027C>T p.Ser676Leu  ·  MSH2  ·  BRAF V600E"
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
        A transcript + c. change, or a gene with a protein change (BRAF V600E), is looked up online (Ensembl and others): links then open
        the variant itself, and criteria the data settle are scored for you. A protein change is placed on the MANE Select transcript. A
        gene alone opens gene pages.
      </p>

      <div aria-live="polite">
        {localError && (
          <p className="mt-2 rounded bg-red-50 p-2 text-sm font-medium text-red-800" role="alert">
            {localError}
          </p>
        )}
        {running && lookup.stage === 'resolving' && (
          <p className="mt-2 text-sm">Finding the DNA change for {lookup.query} with Ensembl… this can take up to a minute.</p>
        )}
        {running && lookup.stage !== 'resolving' && (
          <p className="mt-2 text-sm">Asking Ensembl, gnomAD, ClinVar, UniProt and others… this can take up to a minute.</p>
        )}
        {lookup.status === 'done' && lookup.choices.length > 0 && (
          <div className="mt-2 rounded bg-blue-50 p-3 text-sm">
            <p className="font-medium">{lookup.query} can come from more than one DNA change. Pick the one in your report:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {lookup.choices.map((c) => (
                <li key={c.query}>
                  <button
                    type="button"
                    onClick={() => {
                      setText(c.query);
                      void run(c.query, undefined, c.origin);
                    }}
                    className="rounded border border-blue-700 bg-white px-3 py-1.5 font-mono hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    {c.query}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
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
            <p>Looked up {lookup.fetchedOn}. Findings are listed under the links.</p>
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
