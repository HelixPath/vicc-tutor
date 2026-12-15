// Input forms for each SOP step. Clinical wording for help text lives in content/steps.ts.

import { FIELD_HELP } from '../content/steps';
import { NULL_VARIANT_TYPES } from '../engine/criteria';
import { formatMaf } from '../engine/format';
import type {
  ArtefactConcern,
  CaseEvidence,
  EvaluationResult,
  FunctionalResult,
  GeneRole,
  GenomeBuild,
  GnomadStatus,
  HotspotSource,
  ToolName,
  ToolPrediction,
  VariantType,
} from '../engine/types';
import { isValidAllele, isValidChrom, isValidTranscript } from '../engine/validation';
import { useCaseStore } from '../store/caseStore';
import {
  CheckboxField,
  NotApplicable,
  NumberField,
  Section,
  SelectField,
  SourceFields,
  TextField,
  YesNoField,
  type Option,
} from '../components/fields';

type Props = { e: CaseEvidence; r: EvaluationResult };
const useUpdate = () => useCaseStore((s) => s.update);

const opts = <T extends string>(values: readonly T[]): Option<T>[] => values.map((v) => ({ value: v, label: v }));

// --------------------------------------------------------------------------- 6.1
export function Step61({ e }: Props) {
  const update = useUpdate();
  const cq = e.callQuality;
  const set = (patch: Partial<typeof cq>) => update((d) => Object.assign(d.callQuality, patch));
  return (
    <>
      <Section title="Call metrics">
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="VAF" unit="%" value={cq.vaf} min={0} max={100} help={FIELD_HELP.vaf} onChange={(vaf) => set({ vaf })} />
          <NumberField label="Read depth" unit="reads" integer min={0} value={cq.depth} onChange={(depth) => set({ depth })} />
          <NumberField label="Alt reads" unit="reads" integer min={0} value={cq.altReads} onChange={(altReads) => set({ altReads })} />
        </div>
      </Section>
      <Section title="Assay limits (from your assay validation)">
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField label="Limit of detection" unit="% VAF" min={0} max={100} value={cq.assayLodVaf} help={FIELD_HELP.assayLodVaf} onChange={(assayLodVaf) => set({ assayLodVaf })} />
          <NumberField label="Minimum depth" unit="reads" integer min={0} value={cq.assayMinDepth} help={FIELD_HELP.assayMinDepth} onChange={(assayMinDepth) => set({ assayMinDepth })} />
          <NumberField label="Minimum alt reads" unit="reads" integer min={0} value={cq.assayMinAltReads} help={FIELD_HELP.assayMinAltReads} onChange={(assayMinAltReads) => set({ assayMinAltReads })} />
        </div>
      </Section>
      <Section title="Artefact check">
        <SelectField<ArtefactConcern>
          label="Artefact concern"
          value={cq.artefactConcern}
          options={[
            { value: 'none', label: 'None' },
            { value: 'repeat', label: 'Repeat region' },
            { value: 'homopolymer', label: 'Homopolymer' },
            { value: 'other', label: 'Other' },
          ]}
          onChange={(v) => set({ artefactConcern: v ?? 'none' })}
        />
        {cq.artefactConcern !== 'none' && (
          <TextField label="Artefact note" value={cq.artefactNote} onChange={(artefactNote) => set({ artefactNote })} multiline />
        )}
        <SourceFields what="call metrics" value={cq.ref} onChange={(ref) => set({ ref })} />
      </Section>
    </>
  );
}

// --------------------------------------------------------------------------- 6.2
const VARIANT_TYPES: Option<VariantType>[] = [
  ...opts<VariantType>(['missense', 'nonsense', 'frameshift', 'canonical splice', 'start loss', 'stop loss', 'in-frame indel', 'synonymous', 'other']),
  { value: 'copy number change', label: 'copy number change (out of scope)' },
  { value: 'fusion', label: 'fusion (out of scope)' },
];

export function Step62({ e }: Props) {
  const update = useUpdate();
  const v = e.variant;
  const set = (patch: Partial<typeof v>) => update((d) => Object.assign(d.variant, patch));
  const setBuild = useCaseStore((s) => s.setBuild);
  const isNull = v.variantType !== null && (NULL_VARIANT_TYPES as readonly string[]).includes(v.variantType);
  const chromErr = v.chrom && !isValidChrom(v.chrom) ? 'Use 1–22, X, Y or MT (with or without "chr").' : null;
  const refErr = v.ref && !isValidAllele(v.ref) ? 'Use A, C, G, T or N.' : null;
  const altErr = v.alt && !isValidAllele(v.alt) ? 'Use A, C, G, T or N.' : null;
  const txErr = v.transcript && !isValidTranscript(v.transcript) ? 'Expected a RefSeq transcript with version, e.g. NM_000251.3.' : null;

  return (
    <>
      <Section title="Genomic position">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField<GenomeBuild> label="Genome build" value={v.genomeBuild} options={opts<GenomeBuild>(['GRCh37', 'GRCh38'])} onChange={(b) => setBuild(b ?? 'GRCh38')} />
          <TextField label="Chromosome" value={v.chrom} onChange={(chrom) => set({ chrom })} error={chromErr} placeholder="e.g. 2" />
          <NumberField label="Position" integer min={1} value={v.pos} onChange={(pos) => set({ pos })} />
          <div className="grid grid-cols-2 gap-4">
            <TextField label="Ref" value={v.ref} onChange={(ref) => set({ ref: ref.toUpperCase() })} error={refErr} />
            <TextField label="Alt" value={v.alt} onChange={(alt) => set({ alt: alt.toUpperCase() })} error={altErr} />
          </div>
        </div>
      </Section>
      <Section title="Gene and HGVS">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Gene symbol" value={v.gene} onChange={(gene) => set({ gene: gene.toUpperCase() })} placeholder="e.g. MSH2" />
          <TextField label="Transcript" value={v.transcript} onChange={(transcript) => set({ transcript: transcript.trim() })} error={txErr} help={FIELD_HELP.transcript} />
          <TextField label="c. notation" value={v.cDot} onChange={(cDot) => set({ cDot })} placeholder="e.g. c.2027C>T" />
          <TextField label="p. notation" value={v.pDot} onChange={(pDot) => set({ pDot })} help={FIELD_HELP.pDot} />
        </div>
        <SelectField<VariantType> label="Variant type" value={v.variantType} options={VARIANT_TYPES} emptyLabel="Choose…" onChange={(variantType) => set({ variantType })} />
      </Section>
      <Section title="Gene role">
        <SelectField<GeneRole> label="Gene role" value={v.geneRole} options={opts<GeneRole>(['oncogene', 'TSG', 'both', 'unknown'])} emptyLabel="Choose…" onChange={(geneRole) => set({ geneRole })} />
        <SourceFields what="gene role" value={v.geneRoleRef} onChange={(geneRoleRef) => set({ geneRoleRef })} />
        <NotApplicable
          when={v.variantType !== null && !isNull}
          reason={`Not applicable: variant is ${v.variantType}. Bona fide TSG status is only used for OVS1 (null variants).`}
        >
          <YesNoField
            label="Bona fide tumour suppressor gene?"
            value={v.bonaFideTsg.value}
            help={FIELD_HELP.bonaFideTsg}
            onChange={(value) => set({ bonaFideTsg: { ...v.bonaFideTsg, value } })}
          />
          <div className="mt-3">
            <SourceFields what="bona fide TSG status" value={v.bonaFideTsg.ref} onChange={(ref) => set({ bonaFideTsg: { ...v.bonaFideTsg, ref } })} />
          </div>
        </NotApplicable>
      </Section>
      <Section title="Single-cause malignancy gene (OP2)">
        <YesNoField
          label="Does this gene cause a malignancy with a single genetic cause (e.g., RB1 in retinoblastoma)?"
          value={e.singleCauseGene.value}
          onChange={(value) => update((d) => (d.singleCauseGene.value = value))}
        />
        <TextField label="Note" value={e.singleCauseGene.note} onChange={(note) => update((d) => (d.singleCauseGene.note = note))} />
        <SourceFields what="single-cause gene" value={e.singleCauseGene.ref} onChange={(ref) => update((d) => (d.singleCauseGene.ref = ref))} />
      </Section>
    </>
  );
}

// --------------------------------------------------------------------------- 6.3
export function Step63({ e }: Props) {
  const update = useUpdate();
  const p = e.population;
  const set = (patch: Partial<typeof p>) => update((d) => Object.assign(d.population, patch));
  return (
    <Section title="gnomAD">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField<GnomadStatus> label="gnomAD status" value={p.gnomadStatus} options={opts<GnomadStatus>(['absent', 'extremely rare', 'present'])} emptyLabel="Choose…" help={FIELD_HELP.gnomadStatus} onChange={(gnomadStatus) => set({ gnomadStatus })} />
        <TextField label="gnomAD version" value={p.gnomadVersion} onChange={(gnomadVersion) => set({ gnomadVersion })} placeholder="e.g. v4.1" />
      </div>
      <NotApplicable when={p.gnomadStatus === 'absent'} reason="Not applicable: the variant is absent from gnomAD, so there is no frequency to enter.">
        <NumberField
          label="Highest population MAF"
          unit="fraction"
          min={0}
          max={1}
          value={p.maxMaf}
          help={FIELD_HELP.maxMaf}
          suffix={p.maxMaf !== null ? `= ${formatMaf(p.maxMaf)}` : undefined}
          onChange={(maxMaf) => set({ maxMaf })}
        />
      </NotApplicable>
      <SourceFields what="gnomAD data" value={p.ref} onChange={(ref) => set({ ref })} />
    </Section>
  );
}

// --------------------------------------------------------------------------- 6.4
export function Step64({ e }: Props) {
  const update = useUpdate();
  const pr = e.prior;
  return (
    <>
      <Section title="Same amino acid change (OS1)">
        <YesNoField
          label="Is the same amino acid change already classified oncogenic under this standard?"
          value={pr.sameAaChangeOncogenic.value}
          onChange={(v) => update((d) => (d.prior.sameAaChangeOncogenic.value = v))}
        />
        <SourceFields what="same amino acid change" value={pr.sameAaChangeOncogenic.ref} onChange={(ref) => update((d) => (d.prior.sameAaChangeOncogenic.ref = ref))} />
      </Section>
      <Section title="Different missense at the same residue (OM4)">
        <YesNoField
          label="Is a different missense change at the same residue already classified oncogenic?"
          value={pr.differentMissenseSameResidueOncogenic.value}
          onChange={(v) => update((d) => (d.prior.differentMissenseSameResidueOncogenic.value = v))}
        />
        <SourceFields
          what="other missense at this residue"
          value={pr.differentMissenseSameResidueOncogenic.ref}
          onChange={(ref) => update((d) => (d.prior.differentMissenseSameResidueOncogenic.ref = ref))}
        />
      </Section>
      <Section title="ClinVar (context only)">
        <CheckboxField
          label="ClinVar lists a germline pathogenic or likely pathogenic entry"
          checked={pr.clinvarGermlinePathogenic}
          help={FIELD_HELP.clinvar}
          onChange={(v) => update((d) => (d.prior.clinvarGermlinePathogenic = v))}
        />
        <TextField label="ClinVar note" value={pr.clinvarNote} multiline onChange={(v) => update((d) => (d.prior.clinvarNote = v))} placeholder="Classification, review status, accession" />
      </Section>
    </>
  );
}

// --------------------------------------------------------------------------- 6.5
export function Step65({ e, r }: Props) {
  const update = useUpdate();
  const h = e.hotspot;
  const set = (patch: Partial<typeof h>) => update((d) => Object.assign(d.hotspot, patch));
  return (
    <Section title="Hotspot counts">
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Tumours with a change at this residue" integer min={0} value={h.tumoursAtResidue} help={FIELD_HELP.hotspotCounts} onChange={(tumoursAtResidue) => set({ tumoursAtResidue })} />
        <NumberField label="Tumours with this exact change" integer min={0} value={h.tumoursWithExactChange} onChange={(tumoursWithExactChange) => set({ tumoursWithExactChange })} />
      </div>
      <SelectField<Exclude<HotspotSource, ''>>
        label="Hotspot source"
        value={h.hotspotSource || null}
        options={opts(['cancerhotspots.org', 'COSMIC'] as const)}
        emptyLabel="Choose…"
        onChange={(v) => set({ hotspotSource: v ?? '' })}
      />
      <div className="rounded border-l-4 border-blue-700 bg-blue-50 p-3" aria-live="polite">
        <p className="text-sm font-semibold text-blue-900">Branch taken</p>
        <p className="text-sm text-slate-900">{r.hotspot.explanation}</p>
        <p className="mt-1 text-xs text-slate-700">
          Rules: ≥50 at residue and ≥10 exact → OS3 · &lt;50 at residue and ≥10 exact → OM3 · 1–9 exact → OP3 · otherwise none.
        </p>
      </div>
      <SourceFields what="hotspot counts" value={h.ref} onChange={(ref) => set({ ref })} />
    </Section>
  );
}

// --------------------------------------------------------------------------- 6.6
export function Step66({ e }: Props) {
  const update = useUpdate();
  const dm = e.domain;
  const set = (patch: Partial<typeof dm>) => update((d) => Object.assign(d.domain, patch));
  return (
    <Section title="Functional domain (OM1)">
      <YesNoField
        label="Is the residue in a critical, well-established part of a functional domain (e.g., enzyme active site)?"
        value={dm.criticalDomain}
        onChange={(criticalDomain) => set({ criticalDomain })}
      />
      <TextField label="Domain description" value={dm.domainDescription} onChange={(domainDescription) => set({ domainDescription })} placeholder="Domain name and residue range" />
      <TextField label="UniProt accession" value={dm.uniprotAccession} onChange={(uniprotAccession) => set({ uniprotAccession: uniprotAccession.trim() })} help="Optional. Makes the UniProt link open the protein entry directly." />
      <SourceFields what="domain assessment" value={dm.ref} onChange={(ref) => set({ ref })} />
    </Section>
  );
}

// --------------------------------------------------------------------------- 6.7
export function Step67({ e }: Props) {
  const update = useUpdate();
  const f = e.functional;
  const set = (patch: Partial<typeof f>) => update((d) => Object.assign(d.functional, patch));
  return (
    <Section title="Functional studies (OS2 / SBS2)">
      <SelectField<FunctionalResult>
        label="Overall functional result"
        value={f.functionalResult}
        options={opts<FunctionalResult>(['damaging', 'no damaging effect', 'conflicting', 'none'])}
        emptyLabel="Choose…"
        help={FIELD_HELP.functionalResult}
        onChange={(functionalResult) => set({ functionalResult })}
      />
      <TextField label="PMIDs" value={f.pmids} onChange={(pmids) => set({ pmids })} placeholder="Comma-separated, e.g. 12345678, 23456789" />
      <TextField label="MaveDB notes" value={f.maveDbNotes} multiline onChange={(maveDbNotes) => set({ maveDbNotes })} />
      <SourceFields what="functional studies" value={f.ref} onChange={(ref) => set({ ref })} />
    </Section>
  );
}

// --------------------------------------------------------------------------- 6.8
const TOOLS: ToolName[] = ['REVEL', 'AlphaMissense', 'CADD', 'SpliceAI'];

export function Step68({ e, r }: Props) {
  const update = useUpdate();
  const synonymous = e.variant.variantType === 'synonymous';
  return (
    <>
      {TOOLS.map((tool) => {
        const t = e.computational.tools[tool];
        return (
          <Section key={tool} title={tool}>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField<ToolPrediction>
                label={`${tool} prediction`}
                value={t.prediction}
                options={opts<ToolPrediction>(['damaging', 'benign', 'uncertain'])}
                emptyLabel="Not entered"
                help={FIELD_HELP.tool}
                onChange={(prediction) => update((d) => (d.computational.tools[tool].prediction = prediction))}
              />
              <TextField label={`${tool} score`} value={t.score} onChange={(score) => update((d) => (d.computational.tools[tool].score = score))} />
            </div>
            <SourceFields what={`${tool} prediction`} value={t.ref} onChange={(ref) => update((d) => (d.computational.tools[tool].ref = ref))} />
          </Section>
        );
      })}
      <div className="rounded border-l-4 border-blue-700 bg-blue-50 p-3" aria-live="polite">
        <p className="text-sm font-semibold text-blue-900">Combined verdict: {r.computational.summary}</p>
        <p className="text-sm text-slate-900">{r.computational.explanation}</p>
        {!synonymous && e.variant.variantType !== null && (
          <p className="mt-1 text-sm text-slate-700">SBP2 not applicable: variant is {e.variant.variantType}, not synonymous.</p>
        )}
      </div>
    </>
  );
}

// --------------------------------------------------------------------------- context (6.9)
export function ContextFields({ e }: Props) {
  const update = useUpdate();
  const c = e.context;
  return (
    <Section title="Supporting context (not scored)">
      <p className="text-sm text-slate-700">{FIELD_HELP.context}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="IHC" value={c.ihc} onChange={(ihc) => update((d) => (d.context.ihc = ihc))} placeholder="e.g. loss of MSH2/MSH6" />
        <TextField label="MSI status" value={c.msiStatus} onChange={(msiStatus) => update((d) => (d.context.msiStatus = msiStatus))} />
        <TextField label="TMB" value={c.tmb} onChange={(tmb) => update((d) => (d.context.tmb = tmb))} placeholder="mut/Mb" />
      </div>
    </Section>
  );
}
