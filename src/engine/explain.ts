// Step-by-step explanation of a calculator score. Pure; wording comes from content/calcText.ts.
//
// Algorithm (same as calculate()):
//  1. Take the selected criteria.
//  2. Walk RESOLUTION_ORDER (strongest first). A selected criterion is counted unless an exclusion rule
//     says it is not used when one of the criteria already counted applies.
//  3. Total = sum of the counted points.
//  4. Class = the band in CLASS_BANDS containing the total.
//  5. Distance to the neighbouring bands (simple arithmetic, no new rules).

import { CALC_TEXT as T, fill } from '../content/calcText';
import { calculate, type CalculatorResult } from './calculator';
import { CLASS_BANDS } from './classify';
import { CRITERIA_BY_CODE } from './criteria';
import { RESOLUTION_ORDER } from './exclusions';
import { formatBand, formatPoints } from './format';
import type { AutoDecision } from './autoCriteria';
import type { CriterionCode } from './types';

export interface ExplanationStep {
  title: string;
  lines: { text: string; tone?: 'counted' | 'excluded' | 'warning' }[];
}

const sumTerms = (pts: number[]) => (pts.length ? pts.map(formatPoints).join(' ') : '0');

export function explain(
  selected: Iterable<CriterionCode>,
  auto: Partial<Record<CriterionCode, AutoDecision>> = {},
): { result: CalculatorResult; steps: ExplanationStep[] } {
  const set = new Set(selected);
  const result = calculate(set);
  const ordered = RESOLUTION_ORDER.filter((c) => set.has(c));
  const steps: ExplanationStep[] = [];

  // 1. Selected
  steps.push({
    title: T.step1Title,
    lines: ordered.length
      ? ordered.map((code) => {
          const c = CRITERIA_BY_CODE[code];
          const a = auto[code];
          const why = a?.met ? fill(T.autoTag, { reason: a.reason }) : T.userTag;
          return { text: `${fill(T.step1Line, { code, strength: c.strength, points: formatPoints(c.points), text: c.text })} ${why}` };
        })
      : [{ text: T.step1None }],
  });
  if (ordered.length === 0) return { result, steps };

  // 2. Overlaps
  const ex = new Map(result.excluded.map((x) => [x.code, x]));
  steps.push({
    title: T.step2Title,
    lines: [
      { text: fill(T.step2Intro, { order: ordered.join(' → ') }) },
      ...ordered.map((code) => {
        const pts = formatPoints(CRITERIA_BY_CODE[code].points);
        const x = ex.get(code);
        if (!x) return { text: fill(T.counted, { code, points: pts }), tone: 'counted' as const };
        const text = fill(T.notCounted, { code, points: pts, by: x.by, source: x.rule.source, rule: x.rule.ruleText, rationale: x.rule.rationale });
        return { text: x.rule.derived ? `${text} ${T.derivedTag}` : text, tone: 'excluded' as const };
      }),
    ],
  });

  // 3. Sum
  const onc = result.applied.filter((a) => a.points > 0).map((a) => a.points);
  const ben = result.applied.filter((a) => a.points < 0).map((a) => a.points);
  const lines: ExplanationStep['lines'] = [];
  if (onc.length) lines.push({ text: fill(T.sumOncogenic, { terms: sumTerms(onc), sum: formatPoints(onc.reduce((s, p) => s + p, 0)) }) });
  if (ben.length) lines.push({ text: fill(T.sumBenign, { terms: sumTerms(ben), sum: formatPoints(ben.reduce((s, p) => s + p, 0)) }) });
  lines.push({ text: fill(T.sumTotal, { terms: sumTerms(result.applied.map((a) => a.points)), total: formatPoints(result.total) }) });
  steps.push({ title: T.step3Title, lines });

  // 4. Band
  steps.push({
    title: T.step4Title,
    lines: [{ text: fill(T.inBand, { total: formatPoints(result.total), band: formatBand(result.band), className: result.band.label }) }],
  });

  // 5. Distance to neighbouring bands (CLASS_BANDS runs from highest to lowest).
  const i = CLASS_BANDS.findIndex((b) => b.className === result.band.className);
  const higher = CLASS_BANDS[i - 1];
  const lower = CLASS_BANDS[i + 1];
  steps.push({
    title: T.step5Title,
    lines: [
      { text: higher && higher.min !== null ? fill(T.up, { needed: higher.min - result.total, className: higher.label, band: formatBand(higher) }) : T.top },
      { text: lower && lower.max !== null ? fill(T.down, { needed: result.total - lower.max, className: lower.label, band: formatBand(lower) }) : T.bottom },
    ],
  });

  for (const c of result.conflicts) steps[steps.length - 1]!.lines.push({ text: fill(T.conflict, { a: c.a, b: c.b, text: c.text }), tone: 'warning' });
  return { result, steps };
}
