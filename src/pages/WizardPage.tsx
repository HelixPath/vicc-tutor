import { useEffect, useRef, type ComponentType } from 'react';
import { STEPS } from '../content/steps';
import type { CaseEvidence, EvaluationResult, SopStep } from '../engine/types';
import { useCaseStore, useEvaluation } from '../store/caseStore';
import { CriterionChips } from '../components/CriterionChips';
import { LookupBar } from '../components/LookupBar';
import { ResourceLinks } from '../components/ResourceLinks';
import { StepFindings } from '../components/StepFindings';
import { ResultsSummary } from '../components/ResultsSummary';
import { ScoreSidebar } from '../components/ScoreSidebar';
import { StepNav } from '../components/StepNav';
import { ContextFields, Step61, Step62, Step63, Step64, Step65, Step66, Step67, Step68 } from './StepForms';

type FormProps = { e: CaseEvidence; r: EvaluationResult };

const FORMS: Record<SopStep, ComponentType<FormProps>> = {
  '6.1': Step61,
  '6.2': Step62,
  '6.3': Step63,
  '6.4': Step64,
  '6.5': Step65,
  '6.6': Step66,
  '6.7': Step67,
  '6.8': Step68,
  '6.9': ContextFields,
};

const btn =
  'rounded px-4 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-40';

export function WizardPage() {
  const stepIndex = useCaseStore((s) => s.stepIndex);
  const setStep = useCaseStore((s) => s.setStep);
  const evidence = useCaseStore((s) => s.evidence);
  const result = useEvaluation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const index = Math.min(Math.max(stepIndex, 0), STEPS.length - 1);
  const step = STEPS[index]!;
  const Form = FORMS[step.id];
  const isLast = index === STEPS.length - 1;

  // Move focus to the step heading when the step changes (not on first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [index]);

  return (
    <div className="space-y-4">
      <LookupBar />
      <StepNav current={index} onSelect={setStep} result={result} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 space-y-5 lg:order-1">
          <header>
            <p className="font-mono text-sm text-slate-700">
              Step {step.id} · {index + 1} of {STEPS.length}
            </p>
            <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
              {step.title}
            </h2>
          </header>

          <section className="rounded-lg border-l-4 border-blue-700 bg-blue-50 p-4" aria-labelledby="why-h">
            <h3 id="why-h" className="font-semibold text-blue-900">
              What you're doing and why
            </h3>
            <p className="mt-1 text-slate-900">{step.teaching}</p>
          </section>

          <ResourceLinks ids={step.resources} evidence={evidence} />
          <StepFindings step={step.id} />
          {!isLast && <CriterionChips codes={step.criteria} result={result} />}

          {isLast && <ResultsSummary result={result} />}
          <Form e={evidence} r={result} />

          <div className="flex justify-between border-t border-slate-300 pt-4">
            <button type="button" className={`${btn} border border-slate-400 bg-white hover:bg-slate-100`} disabled={index === 0} onClick={() => setStep(index - 1)}>
              ← Back
            </button>
            <button type="button" className={`${btn} bg-blue-700 text-white hover:bg-blue-800`} disabled={isLast} onClick={() => setStep(index + 1)}>
              Next →
            </button>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-4">
            <ScoreSidebar result={result} />
          </div>
        </div>
      </div>
    </div>
  );
}
