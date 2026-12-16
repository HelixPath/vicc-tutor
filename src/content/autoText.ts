// CLINICAL CONTENT — wording for criteria the calculator decides from online data, and the
// "where to check" sources for criteria that need the user's judgement. {placeholders} are filled in.
// TODO(clinical-review): wording and source choices are drafts.

import type { ResourceId } from '../engine/links';
import type { CriterionCode } from '../engine/types';

export const AUTO_TEXT = {
  notNull: 'Not a null variant ({type}), so OVS1 cannot apply.',
  notInframeOrStopLoss: 'Not an in-frame indel or a stop-loss ({type}), so OM2 cannot apply.',
  om2Met: '{type} in a gene OncoKB lists as {role}.',
  om2RoleNo: '{type}, but OncoKB lists the gene as {role}: OM2 needs {needs}.',
  notSynonymous: 'Not synonymous ({type}), so SBP2 cannot apply.',
  gnomadAbsent: 'Not found in gnomAD {version}.',
  gnomadAbsentNotCommon: 'Not found in gnomAD {version}, so not above {pct}.',
  mafAbove: 'Highest population frequency {maf} is above {pct}.',
  mafNotAbove: 'Highest population frequency {maf} is not above {pct}.',
  mafNotRare: 'Highest population frequency {maf} is above 1%, so not extremely rare.',
  hotspot: 'cancerhotspots.org: {residue} tumours at the residue, {exact} with this exact change. {explanation}',
  hotspotOther: 'Hotspot tier from the counts is {tier}, not {code}.',
  hotspotNone: 'Hotspot counts give no tier, so {code} does not apply.',
  // Prior classifications (suggestions for OS1 / OM4; never ticked automatically).
  priorSame: '{db} classifies {gene} {variant} as {classification} ({status}).',
  priorResidue:
    '{db} classifies {gene} {variant}, a different change at this residue, as {classification} ({status}). The SOP asks that your change be at least about as different from the reference amino acid as that one.',
  suggestedTag: 'Suggested',
  suggestedHelp: 'Not ticked: check the record and click the criterion if it applies.',
} as const;

/** Where to look for criteria the user decides. */
export const CHECK_SOURCES: Partial<Record<CriterionCode, ResourceId[]>> = {
  OVS1: ['oncokbGene', 'clingen'],
  OS1: ['oncokbVariant', 'civic', 'clinvar'],
  OS2: ['litvar2', 'mavedb'],
  OS3: ['cancerhotspots', 'cosmic'],
  OM1: ['uniprot'],
  OM2: ['oncokbGene'],
  OM3: ['cancerhotspots', 'cosmic'],
  OM4: ['oncokbVariant', 'cancerhotspots'],
  OP1: ['spliceai'],
  OP2: ['clingen'],
  OP3: ['cancerhotspots', 'cosmic'],
  OP4: ['gnomad'],
  SBVS1: ['gnomad'],
  SBS1: ['gnomad'],
  SBS2: ['litvar2', 'mavedb'],
  SBP1: ['spliceai'],
  SBP2: ['spliceai'],
};
