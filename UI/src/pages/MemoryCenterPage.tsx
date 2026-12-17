import React, { useEffect, useMemo, useState } from 'react';
import { Save, Sparkles, TrendingUp } from 'lucide-react';
import { computeOverviewMetrics, listRecordedDecisionsRemote } from '../services/neverAgainApi';
import { MemoryFilterCategory, NeverAgainStoreState } from '../types/neveragain';
import { parseInrInput } from '../utils/formatters';

interface MemoryCenterPageProps {
  state: NeverAgainStoreState;
  onRecordOutcome: (params: {
    relatedDecisionLabel: string;
    actualOutcome: string;
    amountRecoveredInr: number;
    financialImpact: string;
    verificationStatus: string;
    outcomeDescription: string;
    supportingEvidence: string;
  }) => string;
}

const FILTER_OPTIONS: { key: MemoryFilterCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'successful', label: 'Successful interventions' },
  { key: 'failed', label: 'Failed interventions' },
  { key: 'client', label: 'Client-specific' },
  { key: 'org', label: 'Organization-wide' },
  { key: 'corrected', label: 'Corrected' },
];

export const MemoryCenterPage: React.FC<MemoryCenterPageProps> = ({
  state,
  onRecordOutcome,
}) => {
  const [activeFilter, setActiveFilter] = useState<MemoryFilterCategory>('all');
  const [relatedDecision, setRelatedDecision] = useState(
    state.pendingDecisions[0]?.label ?? 'Select a recorded decision'
  );
  const [actualOutcome, setActualOutcome] = useState('Recovered in full');
  const [amountRecoveredText, setAmountRecoveredText] = useState('₹2,10,000');
  const [financialImpact, setFinancialImpact] = useState('+₹2.1L cashflow');
  const [verificationStatus, setVerificationStatus] = useState('Verified (Bank / Ledger)');
  const [outcomeDesc, setOutcomeDesc] = useState(
    'Client settled overdue balance within 9 days after receiving signed UAT pack.'
  );
  const [supportingEvidence, setSupportingEvidence] = useState(
    'UTR-HDFC-9948210 · Signed_UAT_Nov26.pdf'
  );
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [recordedDecisions, setRecordedDecisions] = useState(state.pendingDecisions);

  useEffect(() => {
    listRecordedDecisionsRemote()
      .then((decisions) => {
        setRecordedDecisions(decisions);
        setRelatedDecision((current) => decisions.some((d) => d.label === current) ? current : decisions[0]?.label ?? '');
      })
      .catch(() => {
        setRecordedDecisions(state.pendingDecisions);
        setRelatedDecision((current) => current || state.pendingDecisions[0]?.label || '');
      });
  }, [state.pendingDecisions]);

  const metrics = computeOverviewMetrics(state);
  const verifiedOutcomeCount = state.memories.filter((m) => m.isVerified).length;

  const filteredMemories = useMemo(() => {
    if (activeFilter === 'all') return state.memories;
    return state.memories.filter((m) => m.categories.includes(activeFilter));
  }, [activeFilter, state.memories]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!relatedDecision.trim()) {
      setSavedToast('Record a human decision before adding an outcome.');
      return;
    }
    const memoryId = onRecordOutcome({
      relatedDecisionLabel: relatedDecision,
      actualOutcome,
      amountRecoveredInr: parseInrInput(amountRecoveredText),
      financialImpact,
      verificationStatus,
      outcomeDescription: outcomeDesc,
      supportingEvidence,
    });
    setSavedToast(
      verificationStatus.startsWith('Verified')
        ? `Outcome ${memoryId} saved and promoted to Hindsight Memory.`
        : `Observation ${memoryId} logged as unverified pending ledger proof.`
    );
  };

  return (
    <>
      {/* 4 Memory KPI Cards */}
      <section
        aria-label="Memory KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Experiences retained
          </span>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
            {metrics.verifiedExperiencesCount}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Experiences recalled
          </span>
          <p className="font-headline text-headline-lg text-teal-text tabular-nums mt-1">
            {state.experiencesRecalledCount}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Verified outcomes
          </span>
          <p className="font-headline text-headline-lg text-success-green-text tabular-nums mt-1">
            {verifiedOutcomeCount}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Lessons learned
          </span>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
            {state.lessonsLearnedCount}
          </p>
        </article>
      </section>

      {/* Main Split: Timeline (7 cols) + Add Outcome & Learning Comparison (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Memory Timeline & Filters (7 cols) */}
        <section className="xl:col-span-7 bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
                Hindsight Memory Timeline
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Verified outcomes are weighted in Decision Studio; unverified observations are flagged.
              </p>
            </div>
          </div>

          {/* Filter Buttons */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter memory experiences"
          >
            {FILTER_OPTIONS.map((f) => {
              const isSelected = activeFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setActiveFilter(f.key)}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-md cursor-pointer transition-colors duration-150 ${
                    isSelected
                      ? 'bg-primary text-on-primary'
                      : 'bg-background border border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Timeline Entries */}
          <div className="flex flex-col gap-3.5">
            {filteredMemories.length === 0 ? (
              <div className="p-4 rounded-sm bg-background border border-outline-variant text-body-sm text-on-surface-variant">
                No memory records match the selected filter.
              </div>
            ) : (
              filteredMemories.map((mem) => {
                const isWarningCard = mem.badgeTone === 'warning';
                const cardClass = isWarningCard
                  ? 'bg-warning-amber-container border-warning-amber'
                  : 'bg-background border-outline-variant';

                const badgeClass =
                  mem.badgeTone === 'success'
                    ? 'bg-success-green-container text-success-green-text'
                    : mem.badgeTone === 'danger'
                      ? 'bg-risk-red-container text-risk-red-text'
                      : 'bg-surface text-warning-amber-text border border-warning-amber';

                const idColor = isWarningCard ? 'text-warning-amber-text' : 'text-teal-text';

                const outcomeColor =
                  mem.badgeTone === 'success' ? 'text-success-green-text' : 'text-risk-red-text';

                return (
                  <article
                    key={mem.id}
                    className={`p-4 rounded-sm border flex flex-col gap-2 ${cardClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-mono-sm font-medium ${idColor}`}>
                          {mem.id}
                        </span>
                        <span className="text-label-md font-semibold text-on-surface">
                          {mem.clientName}
                        </span>
                        <span className="text-label-sm text-on-surface-variant tabular-nums">
                          {mem.date}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-label text-label-sm ${badgeClass}`}
                      >
                        {mem.badgeLabel.toLowerCase().includes('ai') && (
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{mem.badgeLabel}</span>
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface">
                      <strong>Situation:</strong> {mem.situation}{' '}
                      <strong>Decision:</strong> {mem.decision}
                    </p>
                    {mem.outcome && (
                      <p className={`text-body-sm ${outcomeColor}`}>
                        <strong>Outcome:</strong> {mem.outcome}
                      </p>
                    )}
                    {mem.lessonLearned && (
                      <p className="text-body-sm text-on-surface-variant">
                        <strong>Lesson learned:</strong> {mem.lessonLearned}
                      </p>
                    )}
                    {mem.statusNote && (
                      <p className="text-body-sm text-on-surface-variant">
                        <strong>Status:</strong> {mem.statusNote}
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT: Add Outcome + Learning Comparison (5 cols) */}
        <div className="xl:col-span-5 flex flex-col gap-5">
          {/* Add Outcome Panel */}
          <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-3.5">
            <div className="pb-2.5 border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">Add Outcome</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Close the feedback loop so future recommendations learn from reality.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div>
                <label
                  htmlFor="out-decision"
                  className="block font-label text-label-md text-on-surface mb-1"
                >
                  Related decision
                </label>
                <select
                  id="out-decision"
                  value={relatedDecision}
                  onChange={(e) => setRelatedDecision(e.target.value)}
                  className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                >
                  {recordedDecisions.map((d) => (
                    <option key={d.id} value={d.label}>
                      {d.label}
                    </option>
                  ))}
                  {recordedDecisions.length === 0 && <option value="">No recorded decisions yet</option>}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="out-status"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Actual outcome
                  </label>
                  <select
                    id="out-status"
                    value={actualOutcome}
                    onChange={(e) => setActualOutcome(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                  >
                    <option>Recovered in full</option>
                    <option>Partial recovery</option>
                    <option>Dispute escalated</option>
                    <option>Written off / Delayed</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="out-amount"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Amount recovered (INR)
                  </label>
                  <input
                    id="out-amount"
                    type="text"
                    value={amountRecoveredText}
                    onChange={(e) => setAmountRecoveredText(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface tabular-nums focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="out-impact"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Financial impact
                  </label>
                  <input
                    id="out-impact"
                    type="text"
                    value={financialImpact}
                    onChange={(e) => setFinancialImpact(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                  />
                </div>
                <div>
                  <label
                    htmlFor="out-verify"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Verification status
                  </label>
                  <select
                    id="out-verify"
                    value={verificationStatus}
                    onChange={(e) => setVerificationStatus(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                  >
                    <option>Verified (Bank / Ledger)</option>
                    <option>Unverified Observation</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="out-desc"
                  className="block font-label text-label-md text-on-surface mb-1"
                >
                  Outcome description
                </label>
                <textarea
                  id="out-desc"
                  rows={2}
                  value={outcomeDesc}
                  onChange={(e) => setOutcomeDesc(e.target.value)}
                  className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                />
              </div>

              <div>
                <label
                  htmlFor="out-evidence"
                  className="block font-label text-label-md text-on-surface mb-1"
                >
                  Supporting evidence
                </label>
                <input
                  id="out-evidence"
                  type="text"
                  value={supportingEvidence}
                  onChange={(e) => setSupportingEvidence(e.target.value)}
                  className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                />
              </div>

              <button
                type="submit"
                disabled={!relatedDecision.trim()}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
                <span>Record Verified Outcome</span>
              </button>

              {savedToast && (
                <div className="px-3 py-2 rounded-sm bg-success-green-container border border-success-green text-success-green-text text-body-sm font-medium">
                  {savedToast}
                </div>
              )}
            </form>
          </section>

          {/* Learning Comparison Section */}
          <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">
                Learning Comparison — How recommendations evolved
              </h2>
            </div>

            <div className="p-3 rounded-sm bg-background border border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">
                BEFORE VERIFIED OUTCOMES
              </span>
              <p className="text-body-sm text-on-surface mt-1">
                Recommendations used <strong>current ledger data</strong> and no confirmed organizational outcome history.
              </p>
            </div>

            <div className="p-3 rounded-sm bg-teal-container border border-teal-border">
              <span className="font-label text-label-sm text-teal-text">
                AFTER VERIFIED OUTCOMES
              </span>
              <p className="text-body-sm text-on-surface mt-1">
                {verifiedOutcomeCount > 0
                  ? `NeverAgain has retained ${verifiedOutcomeCount} verified outcome${verifiedOutcomeCount === 1 ? '' : 's'} and weights them in future decision guidance.`
                  : 'Record a verified outcome to establish a future NeverAgain recommendation pattern.'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};
