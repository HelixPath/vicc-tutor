// CLINICAL CONTENT — wording of the score explanation ("How this score was calculated").
// A pathologist can edit these sentences without touching the logic in engine/explain.ts.
// {placeholders} are filled in by the engine.

export const CALC_TEXT = {
  method: [
    'Each criterion you select carries fixed points: very strong ±8, strong ±4, moderate ±2, supporting ±1 (oncogenic positive, benign negative).',
    'Some criteria describe the same evidence. To avoid counting it twice, the criteria are checked from strongest to weakest, and a criterion is not counted when an overlap rule names a criterion that is already counted.',
    'The points of the counted criteria are added up.',
    'The total is placed in its class band.',
  ],
  step1Title: 'Criteria you selected',
  step1None: 'Nothing selected yet, so the total is 0.',
  step1Line: '{code} ({strength}, {points}): {text}.',
  autoTag: '[Automatic: {reason}]',
  userTag: '[Your choice]',
  step2Title: 'Check for overlaps, strongest first',
  step2Intro: 'Order checked: {order}.',
  counted: '{code} ({points}): counted.',
  notCounted: '{code} ({points}): not counted, because {by} is already counted. Rule ({source}): {rule} {rationale}',
  derivedTag: 'This rule is derived from the SOP and awaits clinical review.',
  step3Title: 'Add up the counted points',
  sumOncogenic: 'Oncogenic: {terms} = {sum}',
  sumBenign: 'Benign: {terms} = {sum}',
  sumTotal: 'Total: {terms} = {total}',
  step4Title: 'Place the total in a class band',
  inBand: '{total} falls in the band {band}, so the class is {className}.',
  step5Title: 'How far from the next class',
  up: '{needed} more oncogenic point(s) would make it {className} ({band}).',
  down: '{needed} more benign point(s) would make it {className} ({band}).',
  top: 'This is already the highest class.',
  bottom: 'This is already the lowest class.',
  conflict: 'Check: {a} and {b} contradict each other. {text}',
} as const;

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
