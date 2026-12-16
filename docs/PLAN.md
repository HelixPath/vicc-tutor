# VICC Oncogenicity Tutor — Plan

Local, browser-only teaching app that walks pathology residents through the lab SOP
"Oncogenicity classification of somatic variants (ClinGen/CGC/VICC)" (Horak et al.,
Genet Med 2022). Teaching tool only — not for clinical sign-out.

## Constraints (summary)
- Vite + React + TypeScript (strict) + Tailwind + Zustand + Vitest/RTL. Static `dist/`.
- No backend or accounts. ~~No API calls or data fetching~~ — **changed 2026-12-14 at the user's request:** an
  online lookup (see below) calls public APIs from the browser. Deep links still open in a new tab.
- No patient identifier fields. localStorage + JSON import/export only. Works offline after first load, except
  the online lookup.
- Hosted on GitHub Pages: https://helixpath.github.io/vicc-tutor/ (repo HelixPath/vicc-tutor, public). The site is
  served from the `gh-pages` branch, which holds only the built `dist/`. Publish with `npm run deploy` (tests,
  build, push `dist/` to gh-pages).
- All clinical content (criteria, points, exclusions, class bands, warnings config, step text,
  glossary, explanation templates) lives in data files under `src/engine/*` data modules and
  `src/content/`, separate from logic, so a pathologist can review them without reading React.

## Milestones (check in with the user after each)
| # | Scope | Done when |
|---|-------|-----------|
| M1 | Project setup, `CaseEvidence` data model, rules engine (criteria, exclusions, hotspot tier, classify, warnings, trace), table-driven Vitest tests, MSH2 placeholder fixture | `npm test` green, engine coverage ≥ 90 % |
| M2 | Wizard UI: 9 steps (6.1–6.9), teaching text, deep links + tips, inputs with validation, live criterion chips, source/date fields, progress bar, live score sidebar, N/A greying | Full case can be entered; score updates live |
| M3 | Explanation panel: summary, applied/excluded/not-met tables, reasoning trace, points ladder, "what would change the class", warnings, reporting reminder; all wording from templates in `content/` | Every criterion explained |
| M4 | Glossary page + inline term popovers, case list (create/duplicate/rename/delete), autosave, JSON import/export, Markdown worksheet export, print stylesheet, re-score history | |
| M5 | Polish, accessibility (keyboard, focus, AA contrast), 360 px responsiveness, README with clinical content review checklist | |

## Engine design
- `criteria.ts` — 17 criteria (code, points, strength, direction, SOP text). Data only.
- `exclusions.ts` — exclusion rules as data (`{ excluded, ifAnyApplied, source, derived }`) plus
  the fixed resolution order.
- `classify.ts` — class bands as data + `classify(total)`.
- `evaluate.ts` — `evaluate(evidence: CaseEvidence): EvaluationResult`:
  1. Scope check (CNV/fusion → scoring blocked).
  2. Each criterion's *met / not met* test with a plain-language reason.
  3. Exclusions resolved in fixed order (very strong → strong → moderate → supporting; within a
     tier, an order that respects dependencies, e.g. OM4 before OM3). A criterion excluded by
     another can no longer exclude anything.
  4. Sum → class → warnings → ordered trace.
  Every criterion lands in exactly one of `applied` / `excluded` / `notMet`.
- `links.ts` — pure URL builders (patterns verified in M2; unverifiable ones fall back to home/search).
- Wording of reasons/trace lives in `content/templates.ts` (editable by a pathologist).

## Status
- M1 done 2026-12-14.
- M2 done 2026-12-14 (wizard, chips, links, live score; basic results view on 6.9 — the full
  explanation panel is M3). The current case autosaves to localStorage already; the case list is M4.
- Online lookup added 2026-12-14 (see above); app hosted on GitHub Pages (https://helixpath.github.io/vicc-tutor/).
- Deep links: GeneBe, SpliceAI Lookup, UCSC, ClinVar, ClinGen, UniProt confirmed. gnomAD and OncoKB
  are JavaScript apps, so their variant routes need a check in a real browser (TODO in links.ts).

## Interface (changed 2026-12-15 at the user's request)
One page (changed from two tabs on 2026-12-15 at the user's request): the lookup box at the top, then
the source links, the criteria to click, and the "Found online" facts in one column, with the score and
its explanation in a panel fixed on the right (below the page on narrow screens). The 9-step guided wizard was **removed** at the user's request
(its code is in git history, commit before "Remove guided steps"). The evidence engine (`evaluate.ts`) and
its tests are kept but no screen uses it now; the calculator uses its `resolveExclusions`.
- **Lookup and sources**: one box takes `NM_… c.…` (looked up online), a gene (`MSH2`) or a gene and
  change (`BRAF V600E`). Every source opens as a card on that variant or gene; a badge says whether it opens
  the variant, the gene, or only the home page. What the lookup finds is listed under the links as facts,
  grouped by source.
- **Score calculator** (same page): after a lookup, criteria the SOP's own definitions settle from the data are decided
  automatically (`engine/autoCriteria.ts`, wording in `content/autoText.ts`) and pre-selected:
  OVS1/OM2/SBP2 ruled out by variant type (VEP); OM2 met for in-frame indel in oncogene/TSG or stop-loss in
  TSG (gene role from OncoKB's public cancer gene list); OP4 met when absent from gnomAD; SBS1/SBVS1 from the
  highest population MAF (> 1 % / > 5 %); OS3/OM3/OP3 from cancerhotspots.org counts. Everything else
  (bona fide TSG, prior classification, functional studies, critical domain, computational verdict,
  "extremely rare", single-cause gene) is the user's judgement; those cards show the facts found and links
  to check. The user can change any choice ("Changed by you", "Reset to online data"). Then click criteria. Beside the score, "How this score was calculated" explains it:
  1. criteria selected; 2. overlap check strongest-first (RESOLUTION_ORDER), each criterion counted or not
  counted with the rule, its SOP source and rationale (derived rules labelled); 3. the sum written out
  (oncogenic, benign, total); 4. the class band the total falls in; 5. points needed to reach the
  neighbouring classes; contradictions (CONFLICTING_PAIRS, derived) as warnings.
  Logic: `engine/calculator.ts`, `engine/explain.ts`. Wording: `content/calcText.ts` (pathologist-editable).

## Online lookup (added 2026-12-14)
Paste e.g. `NM_000251.3 c.2027C>T p.Ser676Leu` in "Look up a variant online" (`src/lookup/`).
- **Ensembl VEP** resolves the HGVS: gene, p. notation, consequence, GRCh38 and GRCh37 positions. Alleles
  are turned to the + strand, checked against the reference genome, and indels are left-aligned (VCF/gnomAD
  style). These identity fields are filled in straight away (replacing what was there).
- Everything else is listed as facts under the links (originally per-step suggestions to accept; since the
  guided steps were removed they are information only):
  variant type (VEP, 6.2) · gnomAD v4 highest ancestry-group AF or "absent" (6.3) · ClinVar exact-match
  classification (6.4) · cancerhotspots.org counts (6.5) · UniProt accession + features covering the residue
  (6.6) · REVEL (MyVariant/dbNSFP), AlphaMissense, CADD, SpliceAI scores (6.8).
- Notes only (no values): CIViC records (6.4), MaveDB score sets (6.7), cautions (gnomAD coverage/filters,
  numbering mismatches, typed p. differing from VEP).
- No thresholds are applied: tool predictions, gnomAD status (except "absent"), critical domain and gene role
  stay the resident's decisions.
- Not fetched: OncoKB and COSMIC (licence/token), GeneBe and LitVar2 (refuse browser calls) — links only.
- `npm run test:live` checks the real APIs still answer as expected.
- **Gene + protein change** (`BRAF V600E`, added 2026-12-15, `lookup/resolveProtein.ts`): Ensembl's canonical
  protein for the gene → variant recoder lists every genomic change giving that protein change → VEP names
  each on the MANE Select RefSeq transcript (protein change must match) → the full lookup runs. Several
  possible DNA changes: the user picks one. (Looking up "GENE:p." by gene name was rejected: for EGFR L858R
  it returned three positions, one per transcript numbering.)
- **Earlier classifications (OS1/OM4), suggestions only** (user's decision 2026-12-15): ClinVar records on
  the same transcript at the same residue with an oncogenicity classification of Oncogenic / Likely
  oncogenic (search lists all 19 changes at the residue, since ClinVar truncates wildcards), and CIViC
  ONCOGENIC assertions (Oncogenic / Likely oncogenic, not rejected, single-variant profiles) at the same
  residue. Same amino-acid change → hint on OS1; another missense at the residue, when the variant is a
  missense → hint on OM4. Never ticked automatically.

### New questions from the lookup (marked TODO(clinical-review))
16. **gnomAD "highest population MAF"** — the lookup takes the highest ancestry group (exome + genome
    added), including "remaining", ASJ, FIN and MID. Should it instead follow gnomAD's grpmax, which leaves
    some groups out?
17. **VEP consequence → variant type** mapping (e.g. `splice_donor_region_variant` → "other").
19. **Gene role source** — OncoKB's cancer gene list "geneType" decides OM2 automatically. OK as the source?
20. **OP1/SBP1 thresholds** — ANSWERED 2026-12-15: keep manual (scores shown, no cut-offs).
    **OP4 "extremely rare"** — ANSWERED 2026-12-15: automatic only when absent from gnomAD; no frequency cut-off.
21. **Earlier classifications** — should "Likely oncogenic" (ClinVar, CIViC) be shown for OS1/OM4 as well as
    "Oncogenic"? Should CIViC assertions that are submitted but not yet accepted be shown? Both are shown
    now, labelled.
18. **ClinVar germline P/LP box** — ticked on accept for Pathogenic, Likely pathogenic, Pathogenic/Likely
    pathogenic only.

## Assumptions made for M1 (all marked `TODO(clinical-review)` in code)
Where the brief is silent I chose the most literal reading and flagged it; nothing here adds a new
clinical rule.

## Questions for the user (unclear parts of the brief)
1. **OP4 "extremely rare"** — no numeric threshold is given. M1 uses the resident's choice of
   `gnomadStatus` (absent / extremely rare → OP4 met). Should there be a numeric MAF cut-off (and
   what value)? The example "MAF 0.3 % is above extremely rare" implies one.
2. **MAF units** — gnomAD shows allele frequency as a fraction (e.g. 0.0003). M1 stores `maxMaf`
   as a fraction and compares with 0.01 / 0.05; the UI will show the % alongside. Thresholds are
   strict (`> 1 %`, `> 5 %`), so exactly 1 % → no SBS1, exactly 5 % → SBS1 not SBVS1. Correct?
3. **Computational evidence (OP1/SBP1)** — (a) Do all four tools (REVEL, AlphaMissense, CADD,
   SpliceAI) count toward "all computational evidence", or is SpliceAI only for splicing/SBP2?
   (b) Are tools left blank ignored (M1: yes), and does any "uncertain" make the set "mixed"
   (M1: yes)? (c) Is a minimum number of tools required (M1: at least one)?
   (d) Should OP1/SBP1 be restricted to certain variant types (e.g. missense)? M1: no restriction.
4. **SBP2 "no predicted splicing effect"** — derive from SpliceAI = benign, or a separate
   resident checkbox? M1: SpliceAI tagged benign.
5. **OVS1 "exon deletion"** — exon deletions are copy-number events, which are out of scope.
   M1 offers no exon-deletion variant type. Should it be added as a null type?
6. **OM2 with gene role "both" / "unknown"** — M1: "both" counts as oncogene and TSG; "unknown"
   → OM2 not met. Stop-loss requires TSG or both.
7. **OVS1 gene check** — M1 uses only the `bonaFideTsg` flag (not `geneRole`). If `bonaFideTsg` is
   true but `geneRole` is "oncogene", M1 still applies OVS1 and raises an inconsistency warning. OK?
8. **Call-quality warning (SOP 6.1)** — `assayLod` is read as a VAF limit (%). "Alt reads or depth
   below the LoD" needs minimum alt reads and depth; M1 adds optional `assayMinDepth` and
   `assayMinAltReads` fields for the resident to enter from their assay validation (no default
   numbers invented). Acceptable?
9. **Germline VAF window** — M1 uses 40–60 % inclusive and ≥ 90 %, configurable. Please confirm the
   full cancer-predisposition gene list (brief says "MSH2, MLH1, MSH6, PMS2, BRCA1, BRCA2, TP53,
   etc."). M1 uses only those seven.
10. **ClinVar germline-pathogenic reminder** — M1 adds a boolean "ClinVar lists a germline
    pathogenic/likely pathogenic entry" next to the free-text note to trigger the SOP 6.4 reminder.
11. **Hotspot data sanity** — if `tumoursWithExactChange > tumoursAtResidue`, M1 still applies the
    tier as written in 4.2 and raises a warning. OK?
12. **Transcript validation** — M1 accepts RefSeq `NM_123456.7` only. Should Ensembl `ENST…\.n`
    also be accepted?
13. **SOP section 5 resources table** — I don't have its text except the LitVar2 tips. The "What to
    look for here" tips will be drafts marked `TODO(clinical-review)` until you send the table.
14. **SOP section references** — I only know 2, 6.1–6.9, 7.3, 9.1–9.4. Other references will not be
    invented.
15. **Points bar range −8…+16** — scores can exceed both ends (e.g. OVS1+OS1+OS2 = +16 and more);
    M1 clamps the visual only, never the score. OK?
