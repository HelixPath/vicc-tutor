import { RESOURCES } from '../content/resources';
import { buildLink, type ResourceId } from '../engine/links';
import type { CaseEvidence } from '../engine/types';

export function ResourceLinks({ ids, evidence }: { ids: ResourceId[]; evidence: CaseEvidence }) {
  if (ids.length === 0) return null;
  return (
    <section aria-labelledby="where-to-look">
      <h3 id="where-to-look" className="text-sm font-semibold uppercase tracking-wide text-slate-700">
        Where to look
      </h3>
      <ul className="mt-2 grid gap-3 md:grid-cols-2">
        {ids.map((id) => {
          const res = RESOURCES[id];
          const link = buildLink(id, { variant: evidence.variant, uniprotAccession: evidence.domain.uniprotAccession });
          return (
            <li key={id} className="rounded border border-slate-300 bg-white p-3">
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block rounded bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {res.name}
                <span className="sr-only"> (opens in a new tab)</span>
                <span aria-hidden="true"> ↗</span>
              </a>
              {!link.specific && (
                <span className="ml-2 text-xs text-slate-600">home / search page</span>
              )}
              <p className="mt-2 text-sm font-medium text-slate-800">What to look for here</p>
              <ul className="ml-4 list-disc text-sm text-slate-700">
                {res.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {!res.reviewed && <p className="mt-1 text-xs italic text-slate-600">Draft tip, pending SOP review</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
