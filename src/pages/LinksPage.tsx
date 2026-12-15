import { useEffect, useState } from 'react';
import { LookupBar } from '../components/LookupBar';
import { LINK_GROUPS } from '../content/linkGroups';
import { RESOURCES } from '../content/resources';
import { buildLink, shortProtein, type LinkLevel } from '../engine/links';
import { fetchCivicIds, type CivicIds } from '../lookup/civic';
import { useCaseStore } from '../store/caseStore';

const LEVEL: Record<LinkLevel, { label: string; cls: string }> = {
  variant: { label: 'Opens this variant', cls: 'bg-green-100 text-green-900' },
  gene: { label: 'Opens the gene', cls: 'bg-sky-100 text-sky-900' },
  home: { label: 'Home page: search there', cls: 'bg-slate-200 text-slate-800' },
};

export function LinksPage({ onGuided }: { onGuided: () => void }) {
  const variant = useCaseStore((s) => s.evidence.variant);
  const uniprotAccession = useCaseStore((s) => s.evidence.domain.uniprotAccession);
  const lookup = useCaseStore((s) => s.lookup);
  const [civic, setCivic] = useState<CivicIds>({});
  const gene = variant.gene.trim().toUpperCase();
  const change = shortProtein(variant.pDot)?.short ?? null;

  useEffect(() => {
    setCivic({});
    if (!gene) return;
    let live = true;
    void fetchCivicIds(gene, change).then((ids) => live && setCivic(ids));
    return () => {
      live = false;
    };
  }, [gene, change]);

  const pending = lookup.suggestions.filter((s) => s.status === 'pending').length;
  const title = gene ? `${gene}${variant.pDot ? ` ${variant.pDot}` : ''}${variant.cDot ? ` (${variant.transcript}:${variant.cDot})` : ''}` : '';

  return (
    <div className="space-y-5">
      <LookupBar />
      {!gene ? (
        <p className="rounded-lg border border-dashed border-slate-400 bg-white p-6 text-center text-slate-700">
          Enter a variant or a gene above. Each source below will then open on that gene or variant.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-semibold">Sources for {title}</h2>
            {pending > 0 && (
              <button type="button" onClick={onGuided} className="rounded bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">
                {pending} value{pending === 1 ? '' : 's'} found online: review in guided steps →
              </button>
            )}
          </div>
          {LINK_GROUPS.map((g) => (
            <section key={g.title} aria-labelledby={`grp-${g.title}`}>
              <h3 id={`grp-${g.title}`} className="mb-2 text-lg font-semibold text-slate-800">
                {g.title}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {g.ids.map((id) => {
                  const link = buildLink(id, { variant, uniprotAccession, civic });
                  const res = RESOURCES[id];
                  const lv = LEVEL[link.level];
                  return (
                    <li key={id}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-full flex-col gap-2 rounded-lg border border-slate-300 bg-white p-4 shadow-sm hover:border-blue-700 hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-lg font-semibold text-blue-800">{res.name}</span>
                          <span aria-hidden="true" className="text-blue-800">
                            ↗
                          </span>
                        </span>
                        <span className={`self-start rounded px-2 py-0.5 text-xs font-medium ${lv.cls}`}>{lv.label}</span>
                        <span className="text-sm text-slate-700">{res.tips[0]}</span>
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <p className="text-sm text-slate-600">
            gnomAD, GeneBe, SpliceAI and UCSC need the genomic position: enter a transcript and c. change to open the variant
            there. COSMIC asks you to log in first.
          </p>
        </>
      )}
    </div>
  );
}
