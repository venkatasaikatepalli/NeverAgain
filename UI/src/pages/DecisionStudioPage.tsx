import React, { useEffect, useState } from 'react';
import { Brain, Database, GitCompare, Sparkles } from 'lucide-react';
import { evaluateDecisionApi, evaluateDecisionRemote } from '../services/neverAgainApi';
import {
  DecisionEvaluationResponse,
  DecisionType,
  HumanDecisionChoice,
  NeverAgainStoreState,
  PageRoute,
} from '../types/neveragain';
import { formatInrCompactL, formatInrExact, parseInrInput } from '../utils/formatters';

interface DecisionStudioPageProps {
  state: NeverAgainStoreState;
  initialClientId: string;
  onRecordHumanDecision: (params: {
    clientId: string;
    decisionType: DecisionType;
    proposedAmountInr: number;
    choice: HumanDecisionChoice;
  }) => string;
  onNavigate: (route: PageRoute) => void;
}

const DECISION_TYPES: DecisionType[] = [
  'Approve additional expenditure',
  'Extend client credit',
  'Continue service delivery',
  'Prioritize invoice collection',
  'Resolve billing dispute',
  'Review client financial exposure',
];

const QUICK_USE_CASES = [
  {
    label: 'Verbal credit risk',
    clientId: 'vertex-solutions',
    decisionType: 'Extend client credit' as DecisionType,
    amountText: '₹3,50,000',
    description: 'Extend 45-day net credit terms for Phase 2 despite two open overdue invoices.',
    justification: 'Account team reports a ₹18L expansion pipeline if delivery continues.',
    additionalContext: 'Prior procurement lead change; UAT sign-off pending; no signed PO.',
  },
  {
    label: 'PO dispute hold',
    clientId: 'alpha-technologies',
    decisionType: 'Resolve billing dispute' as DecisionType,
    amountText: '₹2,24,000',
    description: 'Resolve a 20% milestone holdback on the latest enterprise invoice.',
    justification: 'Timesheet and PO documents may be incomplete or submitted after the ERP cutoff.',
    additionalContext: 'AP requires PO annexure and signed timesheets before the milestone can clear.',
  },
  {
    label: 'Low-risk renewal',
    clientId: 'horizon-consulting',
    decisionType: 'Continue service delivery' as DecisionType,
    amountText: '₹1,40,000',
    description: 'Renew monthly delivery without increasing financial controls.',
    justification: 'Recent payment behavior improved and executive escalation recovered prior arrears.',
    additionalContext: 'Continue itemized deliverable logs and standard 30-day terms.',
  },
];

export const DecisionStudioPage: React.FC<DecisionStudioPageProps> = ({
  state,
  initialClientId,
  onRecordHumanDecision,
  onNavigate,
}) => {
  const [clientId, setClientId] = useState(initialClientId || state.clients[0].id);
  const [decisionType, setDecisionType] = useState<DecisionType>('Extend client credit');
  const [amountText, setAmountText] = useState('₹3,50,000');
  const [description, setDescription] = useState(
    'Extend 45-day net credit terms for Phase 2 cloud migration sprint despite two open overdue invoices.'
  );
  const [justification, setJustification] = useState(
    'Account team reports Q1 expansion pipeline of ₹18L if delivery continues uninterrupted through December.'
  );
  const [additionalContext, setAdditionalContext] = useState(
    'Client procurement lead changed on 01 Dec 2026; UAT sign-off pending.'
  );
  const [assessmentMode, setAssessmentMode] = useState<'data' | 'hindsight'>('hindsight');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [evaluation, setEvaluation] = useState<DecisionEvaluationResponse>(() =>
    evaluateDecisionApi(state, {
      clientId: initialClientId || state.clients[0].id,
      decisionType: 'Extend client credit',
      proposedAmountInr: 350000,
      description,
      justification,
      additionalContext,
    })
  );

  useEffect(() => {
    if (initialClientId && initialClientId !== clientId) {
      setClientId(initialClientId);
      const nextEval = evaluateDecisionApi(state, {
        clientId: initialClientId,
        decisionType,
        proposedAmountInr: parseInrInput(amountText),
        description,
        justification,
        additionalContext,
      });
      setEvaluation(nextEval);
      setToastMessage(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialClientId]);

  const handleAnalyze = async () => {
    const request = {
      clientId,
      decisionType,
      proposedAmountInr: parseInrInput(amountText),
      description,
      justification,
      additionalContext,
    };
    try {
      const res = await evaluateDecisionRemote(request);
      setEvaluation(res);
    } catch {
      setEvaluation(evaluateDecisionApi(state, request));
    }
    setToastMessage(null);
  };

  const handleHumanDecision = (choice: HumanDecisionChoice) => {
    const decisionId = onRecordHumanDecision({
      clientId,
      decisionType,
      proposedAmountInr: parseInrInput(amountText),
      choice,
    });
    const clientName =
      state.clients.find((c) => c.id === clientId)?.name ?? evaluation.clientName;
    setToastMessage(
      `Decision "${choice}" (${decisionId}) recorded for ${clientName} (no financial transaction executed).`
    );
  };

  const activeAssessment =
    assessmentMode === 'hindsight' ? evaluation.hindsightMemory : evaluation.dataOnly;

  const riskBoxClasses =
    activeAssessment.riskTone === 'danger'
      ? 'bg-risk-red-container border-risk-red text-risk-red-text'
      : activeAssessment.riskTone === 'warning'
        ? 'bg-warning-amber-container border-warning-amber text-warning-amber-text'
        : 'bg-success-green-container border-success-green text-success-green-text';

  const applyQuickUseCase = (useCase: (typeof QUICK_USE_CASES)[number]) => {
    setClientId(useCase.clientId);
    setDecisionType(useCase.decisionType);
    setAmountText(useCase.amountText);
    setDescription(useCase.description);
    setJustification(useCase.justification);
    setAdditionalContext(useCase.additionalContext);
    setToastMessage(null);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* LEFT PANEL: Decision Input (5 cols) */}
      <section className="xl:col-span-5 bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
        <div className="pb-3 border-b border-outline-variant">
          <h2 className="font-headline text-headline-sm text-on-surface">Decision Input</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Define the proposed financial or delivery commitment to evaluate.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAnalyze();
          }}
          className="flex flex-col gap-3.5"
        >
          <div>
            <label
              htmlFor="ds-client"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Select client
            </label>
            <select
              id="ds-client"
              value={clientId}
              onChange={(e) => {
                const nextId = e.target.value;
                setClientId(nextId);
                setEvaluation(
                  evaluateDecisionApi(state, {
                    clientId: nextId,
                    decisionType,
                    proposedAmountInr: parseInrInput(amountText),
                    description,
                    justification,
                    additionalContext,
                  })
                );
                setToastMessage(null);
              }}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            >
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) — {c.riskLevel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ds-type"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Decision type
            </label>
            <select
              id="ds-type"
              value={decisionType}
              onChange={(e) => setDecisionType(e.target.value as DecisionType)}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            >
              {DECISION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ds-amount"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Proposed expenditure / credit amount (INR)
            </label>
            <input
              id="ds-amount"
              type="text"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface tabular-nums focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            />
          </div>

          <div>
            <label
              htmlFor="ds-desc"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Decision description
            </label>
            <textarea
              id="ds-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            />
          </div>

          <div>
            <label
              htmlFor="ds-just"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Business justification
            </label>
            <textarea
              id="ds-just"
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            />
          </div>

          <div>
            <label
              htmlFor="ds-context"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Additional context
            </label>
            <input
              id="ds-context"
              type="text"
              value={additionalContext}
              onChange={(e) => setAdditionalContext(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
            />
          </div>

          <button
            type="submit"
            className="mt-1 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-lg transition-colors duration-150 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
            <span>Analyze Decision</span>
          </button>
        </form>

        {/* Quick Use Case Scenarios */}
        <div className="pt-4 border-t border-outline-variant">
          <h3 className="font-label text-label-md text-on-surface mb-2">
            Exercise a NeverAgain scenario
          </h3>
          <div className="flex flex-col gap-2">
            {QUICK_USE_CASES.map((useCase) => (
              <button
                key={useCase.label}
                onClick={() => {
                  applyQuickUseCase(useCase);

                  const evalResult = evaluateDecisionApi(state, {
                    clientId: useCase.clientId,
                    decisionType: useCase.decisionType,
                    proposedAmountInr: parseInrInput(useCase.amountText),
                    description: useCase.description,
                    justification: useCase.justification,
                    additionalContext: useCase.additionalContext,
                  });
                  setEvaluation(evalResult);
                }}
                className="flex-1 px-3.5 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-md transition-colors duration-150 cursor-pointer"
              >
                {useCase.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* RIGHT PANEL: AI Decision Assessment (7 cols) */}
      <section className="xl:col-span-7 bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
        {/* Header + Comparison Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
              AI Decision Assessment
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Compare current-data analysis against Hindsight Memory-enriched judgment.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Assessment mode"
            className="inline-flex items-center p-1 rounded-sm bg-background border border-outline-variant gap-1"
          >
            <button
              role="tab"
              type="button"
              aria-selected={assessmentMode === 'data'}
              onClick={() => setAssessmentMode('data')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-label-md cursor-pointer transition-colors duration-150 ${
                assessmentMode === 'data'
                  ? 'bg-surface text-on-surface shadow-sm border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Data Only</span>
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={assessmentMode === 'hindsight'}
              onClick={() => setAssessmentMode('hindsight')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-label-md cursor-pointer transition-colors duration-150 ${
                assessmentMode === 'hindsight'
                  ? 'bg-surface text-teal-text shadow-sm border border-teal-border'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Brain className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Data + Hindsight Memory</span>
            </button>
          </div>
        </div>

        {/* Exposure & Risk Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <span className="font-label text-label-sm text-on-surface-variant">
              Total financial exposure
            </span>
            <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-0.5">
              {formatInrExact(evaluation.totalExposureInr)}
            </p>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {formatInrCompactL(evaluation.openOutstandingInr)} open +{' '}
              {formatInrCompactL(evaluation.proposedAmountInr)} proposed
            </span>
          </div>

          <div className={`p-3 rounded-sm border ${riskBoxClasses}`}>
            <span className="font-label text-label-sm">Assessed risk level</span>
            <p className="font-headline text-headline-sm mt-0.5">{activeAssessment.riskLevel}</p>
            <span className="font-label text-label-sm">{activeAssessment.riskSubtext}</span>
          </div>

          <div className="p-3 rounded-sm bg-teal-container border border-teal-border">
            <span className="font-label text-label-sm text-teal-text">Recommended decision</span>
            <p className="font-title text-title-md text-on-surface mt-0.5">
              {activeAssessment.recommendedDecision}
            </p>
            <span className="font-label text-label-sm text-teal-text">
              {activeAssessment.recommendedSubtext}
            </span>
          </div>
        </div>

        {/* Comparison Box: What changed because of memory? vs Data-Only Baseline */}
        {assessmentMode === 'hindsight' ? (
          <div className="p-3.5 rounded-sm bg-teal-container border border-teal-border ring-1 ring-teal-border/40 shadow-[0_0_0_1px_rgba(20,184,166,0.08)]">
            <div className="flex items-center gap-2 mb-1.5">
              <GitCompare className="w-4 h-4 text-teal-text" aria-hidden="true" />
              <h3 className="font-title text-title-md text-teal-text">
                {activeAssessment.summaryBannerTitle}
              </h3>
            </div>
            <p className="font-body text-body-sm text-on-surface">
              {activeAssessment.summaryBannerText}
            </p>
          </div>
        ) : (
          <div className="p-3.5 rounded-sm bg-background border border-outline-variant">
            <div className="flex items-center gap-2 mb-1.5">
              <Database className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
              <h3 className="font-title text-title-md text-on-surface">
                {activeAssessment.summaryBannerTitle}
              </h3>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {activeAssessment.summaryBannerText}
            </p>
          </div>
        )}

        {/* Assessment Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-on-surface mb-1.5">
              Current data observations
            </h3>
            <ul className="list-disc pl-4 flex flex-col gap-1 text-body-sm text-on-surface-variant">
              {activeAssessment.currentDataObservations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-on-surface mb-1.5">
              Relevant historical experiences
            </h3>
            {activeAssessment.relevantHistoricalExperiences.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                Excluded in Data-Only mode. Switch to Data + Hindsight Memory to surface client precedents.
              </p>
            ) : (
              <ul className="list-disc pl-4 flex flex-col gap-1 text-body-sm text-on-surface-variant">
                {activeAssessment.relevantHistoricalExperiences.map((exp) => (
                  <li key={exp.ref}>
                    <span className="font-mono text-mono-sm text-teal-text">{exp.ref}</span>:{' '}
                    {exp.text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-success-green-text mb-1.5">
              Previously successful interventions
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {activeAssessment.successfulInterventions.text}{' '}
              {activeAssessment.successfulInterventions.ref !== '—' && (
                <span className="font-mono text-mono-sm text-on-surface">
                  ({activeAssessment.successfulInterventions.ref})
                </span>
              )}
            </p>
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-risk-red-text mb-1.5">
              Previously failed interventions
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {activeAssessment.failedInterventions.text}{' '}
              {activeAssessment.failedInterventions.ref !== '—' && (
                <span className="font-mono text-mono-sm text-on-surface">
                  ({activeAssessment.failedInterventions.ref})
                </span>
              )}
            </p>
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-on-surface mb-1.5">
              Alternative actions
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {activeAssessment.alternativeActions}
            </p>
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant">
            <h3 className="font-label text-label-md text-warning-amber-text mb-1.5">
              Missing information
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {activeAssessment.missingInformation}
            </p>
          </div>
        </div>

        {/* Evidence References */}
        <div className="flex flex-wrap items-center gap-2 text-label-sm text-on-surface-variant">
          <span className="font-label font-semibold text-on-surface">Evidence references:</span>
          {activeAssessment.evidenceReferences.map((ref) => (
            <span
              key={ref.code}
              className={`font-mono px-2 py-0.5 rounded-sm border ${
                ref.isMemory
                  ? 'bg-teal-container text-teal-text border-teal-border'
                  : 'bg-background border-outline-variant text-on-surface-variant'
              }`}
            >
              {ref.code}
            </span>
          ))}
        </div>

        {/* Human Decision Controls */}
        <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface">
              Record Human Decision
            </span>
            <span className="font-label text-label-sm text-on-surface-variant">
              Records governance decision only — does not execute financial transactions.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleHumanDecision('Approve')}
              className="px-3.5 py-2 rounded-sm bg-success-green-text text-on-primary hover:opacity-90 font-label text-label-md transition-opacity duration-150 cursor-pointer"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => handleHumanDecision('Approve with Conditions')}
              className="px-3.5 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-md transition-colors duration-150 cursor-pointer"
            >
              Approve with Conditions
            </button>
            <button
              type="button"
              onClick={() => handleHumanDecision('Request More Information')}
              className="px-3.5 py-2 rounded-sm bg-surface text-on-surface border border-outline-variant hover:bg-background font-label text-label-md transition-colors duration-150 cursor-pointer"
            >
              Request More Information
            </button>
            <button
              type="button"
              onClick={() => handleHumanDecision('Hold for Review')}
              className="px-3.5 py-2 rounded-sm bg-risk-red-container text-risk-red-text border border-risk-red hover:opacity-90 font-label text-label-md transition-opacity duration-150 cursor-pointer"
            >
              Hold for Review
            </button>
          </div>

          {toastMessage && (
            <div className="px-3.5 py-2.5 rounded-sm bg-success-green-container border border-success-green text-success-green-text flex flex-wrap items-center justify-between gap-2">
              <span className="text-body-sm font-medium">{toastMessage}</span>
              <button
                type="button"
                onClick={() => onNavigate('memory-center')}
                className="font-label text-label-md underline cursor-pointer"
              >
                Open Memory Center
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
