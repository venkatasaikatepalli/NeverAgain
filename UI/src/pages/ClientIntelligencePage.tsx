import React, { useState } from 'react';
import { Compass, Dna, Plus, Scale, Sparkles } from 'lucide-react';
import { ClientRecord, NeverAgainStoreState, PageRoute } from '../types/neveragain';
import { formatInrExact, formatInrLakhs } from '../utils/formatters';
import { DbClientAccount, importTransactionsDb, onboardClientDb } from '../services/neverAgainApi';

interface ClientIntelligencePageProps {
  state: NeverAgainStoreState;
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onNavigate: (route: PageRoute, clientId?: string) => void;
  onAddInteraction: (clientId: string, title: string, summary: string) => void;
}

type ClientTabKey = 'overview' | 'billing' | 'interactions' | 'decisions' | 'experiences';

export const ClientIntelligencePage: React.FC<ClientIntelligencePageProps> = ({
  state,
  selectedClientId,
  onSelectClient,
  onNavigate,
  onAddInteraction,
}) => {
  const [activeTab, setActiveTab] = useState<ClientTabKey>('overview');
  const [interactionTitle, setInteractionTitle] = useState('');
  const [interactionSummary, setInteractionSummary] = useState('');
  const [showInteractionForm, setShowInteractionForm] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingPhase, setOnboardingPhase] = useState<1 | 2 | 3>(1);
  const [dbClient, setDbClient] = useState<DbClientAccount | null>(null);
  const [onboardingName, setOnboardingName] = useState('Aurum Industries');
  const [onboardingCode, setOnboardingCode] = useState('CL-AURUM');
  const [onboardingIndustry, setOnboardingIndustry] = useState('Manufacturing');
  const [onboardingCountry, setOnboardingCountry] = useState('India');
  const [creditLimit, setCreditLimit] = useState('2500000');
  const [paymentTerms, setPaymentTerms] = useState('30');
  const [onboardingRisk, setOnboardingRisk] = useState<'Low Risk' | 'Medium Risk' | 'High Risk'>('Medium Risk');
  const [importResult, setImportResult] = useState<any>(null);
  const [onboardingMessage, setOnboardingMessage] = useState<string | null>(null);

  const client: ClientRecord =
    state.clients.find((c) => c.id === selectedClientId) ?? state.clients[0];

  const clientMemories = state.memories.filter((m) => m.clientId === client.id);

  const riskBadgeClass =
    client.riskLevel === 'High Risk'
      ? 'bg-risk-red-container text-risk-red-text'
      : client.riskLevel === 'Medium Risk'
        ? 'bg-warning-amber-container text-warning-amber-text'
        : 'bg-success-green-container text-success-green-text';

  // Chart calculations for the selected client
  const maxBillingL = Math.max(
    1,
    ...client.series6m.map((p) => Math.max(p.invoicedLakhs, p.collectedLakhs))
  );
  const maxDelay = Math.max(10, ...client.series6m.map((p) => p.avgDelayDays));
  const maxBalanceL = Math.max(1, ...client.series6m.map((p) => p.outstandingLakhs));

  const delayPoints = client.series6m
    .map((p, i) => {
      const x = 45 + i * 40;
      const y = 92 - (p.avgDelayDays / maxDelay) * 68;
      return `${x},${Math.round(y)}`;
    })
    .join(' ');

  const balancePoints = client.series6m
    .map((p, i) => {
      const x = 45 + i * 40;
      const y = 92 - (p.outstandingLakhs / maxBalanceL) * 68;
      return `${x},${Math.round(y)}`;
    })
    .join(' ');

  const handleInteractionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!interactionTitle.trim() || !interactionSummary.trim()) return;
    onAddInteraction(client.id, interactionTitle.trim(), interactionSummary.trim());
    setInteractionTitle('');
    setInteractionSummary('');
    setShowInteractionForm(false);
  };

  const handleOnboardClient = async (event: React.FormEvent) => {
    event.preventDefault();
    setOnboardingMessage(null);
    try {
      const created = await onboardClientDb({
        name: onboardingName,
        code: onboardingCode,
        industry: onboardingIndustry,
        country: onboardingCountry,
        creditLimitInr: Number(creditLimit) || 0,
        paymentTermsDays: Number(paymentTerms) || 30,
        riskLevel: onboardingRisk,
      });
      setDbClient(created);
      setOnboardingPhase(2);
      setOnboardingMessage(`Phase 1 complete — ${created.name} saved to the database.`);
    } catch (error) {
      setOnboardingMessage(error instanceof Error ? error.message : 'Could not create the client.');
    }
  };

  const handleTransactionImport = async (file: File) => {
    if (!dbClient) return;
    setOnboardingMessage(null);
    try {
      const result = await importTransactionsDb(dbClient.clientId, file);
      setImportResult(result);
      setOnboardingPhase(3);
      setOnboardingMessage(`Phase 2 complete — ${result.acceptedRows} transactions saved; ${result.rejectedRows} rejected.`);
    } catch (error) {
      setOnboardingMessage(error instanceof Error ? error.message : 'Could not import transactions.');
    }
  };

  const tabs: { key: ClientTabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'billing', label: 'Billing History' },
    { key: 'interactions', label: 'Interactions' },
    { key: 'decisions', label: 'Decisions and Outcomes' },
    { key: 'experiences', label: 'Learned Experiences' },
  ];

  return (
    <>
      {/* Client Profile Header Card */}
      <section className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-11 h-11 rounded-md bg-primary text-on-primary flex items-center justify-center font-headline text-headline-sm shrink-0">
            {client.initials}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-headline text-headline-md text-on-surface">{client.name}</h2>
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded-sm bg-background border border-outline-variant text-on-surface-variant">
                {client.code}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-label-sm ${riskBadgeClass}`}
              >
                {client.riskLevel}
              </span>
              <select
                aria-label="Switch client profile"
                value={client.id}
                onChange={(e) => onSelectClient(e.target.value)}
                className="ml-1 rounded-sm border border-outline-variant bg-background px-2.5 py-1 text-label-md text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal cursor-pointer"
              >
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    Switch: {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-1 text-body-sm text-on-surface-variant">
              <span className="tabular-nums">
                Last payment:{' '}
                <strong className="text-on-surface font-medium">{client.lastPaymentDate}</strong>
              </span>
              <span className="tabular-nums">
                Current billing cycle:{' '}
                <strong className="text-on-surface font-medium">
                  {client.currentBillingCycle}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* <button
            type="button"
            onClick={() => setShowOnboarding((open) => !open)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm border border-teal-border bg-teal-container text-teal-text hover:bg-surface-subtle font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Onboard New Client</span>
          </button> */}
          <button
            type="button"
            onClick={() => onNavigate('decision-studio', client.id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-lg transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            <Scale className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
            <span>Evaluate Decision</span>
          </button>
        </div>
      </section>

      {/* 5 Client KPI Cards */}
      <section
        aria-label="Client financial KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 items-stretch"
      >
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">Total invoiced</span>
          <p className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
            {formatInrLakhs(client.totalInvoicedInr)}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">Total collected</span>
          <p className="font-headline text-headline-md text-success-green-text tabular-nums mt-1">
            {formatInrLakhs(client.totalCollectedInr)}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Outstanding balance
          </span>
          <p className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
            {formatInrLakhs(client.outstandingInr)}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Overdue balance
          </span>
          <p
            className={`font-headline text-headline-md tabular-nums mt-1 ${
              client.overdueInr > 0 ? 'text-risk-red-text' : 'text-success-green-text'
            }`}
          >
            {formatInrLakhs(client.overdueInr)}
          </p>
        </article>
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <span className="font-label text-label-md text-on-surface-variant">
            Average payment delay
          </span>
          <p
            className={`font-headline text-headline-md tabular-nums mt-1 ${
              client.avgDelayDays >= state.settings.highRiskDelayTriggerDays
                ? 'text-warning-amber-text'
                : 'text-on-surface'
            }`}
          >
            {client.avgDelayDays} days
          </p>
        </article>
      </section>

      {/* Client Tabs Container */}
      <div className="bg-surface rounded-md border border-outline-variant shadow-sm">
        <div
          role="tablist"
          aria-label="Client Intelligence sections"
          className="flex items-center gap-6 px-4 pt-3 border-b border-outline-variant overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`pb-3 border-b-2 font-label text-label-lg whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  isSelected
                    ? 'border-intelligence-teal text-on-surface'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Panel: Overview */}
        {activeTab === 'overview' && (
          <div role="tabpanel" className="p-4 flex flex-col gap-5">
            {/* 3 Analytical Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Chart 1: Historical Billing vs Payments */}
              <div className="p-3.5 rounded-sm bg-background border border-outline-variant">
                <h3 className="font-label text-label-lg text-on-surface mb-1">
                  Historical billing vs. payments
                </h3>
                <p className="font-label text-label-sm text-on-surface-variant mb-3">
                  Jul – Dec 2026 (₹ Lakhs)
                </p>
                <svg
                  viewBox="0 0 280 120"
                  className="w-full h-28"
                  role="img"
                  aria-label="Historical billing versus payments chart"
                >
                  <line x1="25" y1="100" x2="270" y2="100" stroke="#CBD5E1" />
                  {client.series6m.map((p, idx) => {
                    const x = 35 + idx * 40;
                    const invH = Math.max(6, (p.invoicedLakhs / maxBillingL) * 78);
                    const colH = Math.max(4, (p.collectedLakhs / maxBillingL) * 78);
                    return (
                      <g key={p.month}>
                        <rect
                          x={x}
                          y={100 - invH}
                          width="12"
                          height={invH}
                          rx="2"
                          fill="#0F172A"
                        />
                        <rect
                          x={x + 14}
                          y={100 - colH}
                          width="12"
                          height={colH}
                          rx="2"
                          fill="#0D9488"
                        />
                        <text
                          x={x + 13}
                          y="114"
                          fontSize="10"
                          fill="#64748B"
                          textAnchor="middle"
                        >
                          {p.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Chart 2: Monthly Payment Delays */}
              <div className="p-3.5 rounded-sm bg-background border border-outline-variant">
                <h3 className="font-label text-label-lg text-on-surface mb-1">
                  Monthly payment delays
                </h3>
                <p className="font-label text-label-sm text-on-surface-variant mb-3">
                  Days past due date
                </p>
                <svg
                  viewBox="0 0 280 120"
                  className="w-full h-28"
                  role="img"
                  aria-label="Monthly payment delays trend"
                >
                  <line x1="25" y1="100" x2="270" y2="100" stroke="#CBD5E1" />
                  <polyline
                    fill="none"
                    stroke={client.riskLevel === 'Low Risk' ? '#16A34A' : '#DC2626'}
                    strokeWidth="2.5"
                    points={delayPoints}
                  />
                  {client.series6m.map((p, idx) => {
                    const cx = 45 + idx * 40;
                    const cy = Math.round(92 - (p.avgDelayDays / maxDelay) * 68);
                    return (
                      <g key={p.month}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r="3.5"
                          fill={client.riskLevel === 'Low Risk' ? '#16A34A' : '#DC2626'}
                        />
                        {idx === client.series6m.length - 1 && (
                          <text
                            x={cx}
                            y={cy - 8}
                            fontSize="10"
                            fill={client.riskLevel === 'Low Risk' ? '#166534' : '#991B1B'}
                            textAnchor="middle"
                            fontWeight="600"
                          >
                            {p.avgDelayDays}d
                          </text>
                        )}
                        <text x={cx} y="114" fontSize="10" fill="#64748B" textAnchor="middle">
                          {p.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Chart 3: Outstanding Balance Trend */}
              <div className="p-3.5 rounded-sm bg-background border border-outline-variant">
                <h3 className="font-label text-label-lg text-on-surface mb-1">
                  Outstanding balance trend
                </h3>
                <p className="font-label text-label-sm text-on-surface-variant mb-3 tabular-nums">
                  Cumulative exposure ({formatInrLakhs(client.outstandingInr)})
                </p>
                <svg
                  viewBox="0 0 280 120"
                  className="w-full h-28"
                  role="img"
                  aria-label="Outstanding balance trend"
                >
                  <line x1="25" y1="100" x2="270" y2="100" stroke="#CBD5E1" />
                  <polyline
                    fill="none"
                    stroke="#D97706"
                    strokeWidth="2.5"
                    points={balancePoints}
                  />
                  {client.series6m.map((p, idx) => {
                    const cx = 45 + idx * 40;
                    const cy = Math.round(92 - (p.outstandingLakhs / maxBalanceL) * 68);
                    return (
                      <g key={p.month}>
                        <circle cx={cx} cy={cy} r="3.5" fill="#D97706" />
                        {idx === client.series6m.length - 1 && (
                          <text
                            x={cx - 4}
                            y={cy - 8}
                            fontSize="10"
                            fill="#92400E"
                            textAnchor="middle"
                            fontWeight="600"
                          >
                            ₹{p.outstandingLakhs.toFixed(1)}L
                          </text>
                        )}
                        <text x={cx} y="114" fontSize="10" fill="#64748B" textAnchor="middle">
                          {p.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Client DNA + AI Recommended Next Action */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* Prominent Client DNA Panel (8 cols) */}
              <article className="xl:col-span-8 rounded-md border border-teal-border bg-teal-container p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-teal-border">
                  <div className="flex items-center gap-2">
                    <Dna className="w-4 h-4 text-teal-text" aria-hidden="true" />
                    <h3 className="font-title text-title-md text-teal-text">
                      Client DNA — Hindsight Learned Observations
                    </h3>
                  </div>
                  <span className="font-label text-label-sm px-2 py-0.5 rounded-sm bg-surface text-teal-text border border-teal-border tabular-nums">
                    {client.dnaObservations.length} Verified Observations
                  </span>
                </div>

                <div className="mb-3 px-2.5 py-2 rounded-sm bg-surface border border-teal-border text-label-sm text-on-surface-variant flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-intelligence-teal" aria-hidden="true" />
                  {client.dnaObservations.length > 0 ? 'Database and Hindsight observations; AI fallback remains available.' : 'No verified memory yet; ledger baseline shown.'}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {client.dnaObservations.map((obs) => {
                    const labelColor =
                      obs.tone === 'success'
                        ? 'text-success-green-text'
                        : obs.tone === 'danger'
                          ? 'text-risk-red-text'
                          : obs.tone === 'warning'
                            ? 'text-warning-amber-text'
                            : 'text-on-surface-variant';
                    return (
                      <div
                        key={obs.id}
                        className="p-3 rounded-sm bg-surface border border-outline-variant"
                      >
                        <span className={`font-label text-label-sm ${labelColor}`}>
                          {obs.label}
                        </span>
                        <p className="font-body text-body-sm text-on-surface mt-1">{obs.text}</p>
                        <p className="font-mono text-mono-sm text-teal-text mt-1.5">
                          Ref: {obs.refCode} · {obs.date}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </article>

              {/* AI-Recommended Next Action Panel (4 cols) */}
              <article className="xl:col-span-4 bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Compass className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
                    <h3 className="font-title text-title-md text-on-surface">
                      AI-recommended next action
                    </h3>
                  </div>
                  <p className="font-body text-body-sm text-on-surface mb-3">
                    {client.aiNextAction.summary}
                  </p>
                  <div className="p-2.5 rounded-sm bg-background border border-outline-variant text-label-sm text-on-surface-variant">
                    Grounded in verified outcomes{' '}
                    {client.aiNextAction.groundedRefs.map((ref, i) => (
                      <React.Fragment key={ref}>
                        {i > 0 && ' and '}
                        <span className="font-mono text-on-surface">{ref}</span>
                      </React.Fragment>
                    ))}
                    .
                  </div>
                </div>
                <footer className="pt-3 border-t border-outline-variant flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('decision-studio', client.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-md transition-colors duration-150 cursor-pointer"
                  >
                    <span>Evaluate in Decision Studio</span>
                  </button>
                </footer>
              </article>
            </div>

            {/* Invoice History Table */}
            <div className="rounded-md border border-outline-variant overflow-hidden">
              <div className="px-4 py-3 bg-background border-b border-outline-variant flex items-center justify-between">
                <h3 className="font-title text-title-md text-on-surface">Invoice history</h3>
                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                  Showing {client.invoices.length} recent invoices
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-background border-b border-outline-variant">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                        Invoice ID
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                        Issue date
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                        Due date
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface text-right">
                        Amount
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant bg-surface">
                    {client.invoices.map((inv) => {
                      const badgeStyle =
                        inv.statusTone === 'danger'
                          ? 'bg-risk-red-container text-risk-red-text'
                          : inv.statusTone === 'warning'
                            ? 'bg-warning-amber-container text-warning-amber-text'
                            : inv.statusTone === 'success'
                              ? 'bg-success-green-container text-success-green-text'
                              : 'bg-background border border-outline-variant text-on-surface-variant';
                      return (
                        <tr key={inv.invoiceId} className="hover:bg-background">
                          <td className="px-4 py-2.5 font-mono text-mono-sm text-on-surface">
                            {inv.invoiceId}
                          </td>
                          <td className="px-4 py-2.5 text-body-sm text-on-surface-variant tabular-nums">
                            {inv.issueDate}
                          </td>
                          <td className="px-4 py-2.5 text-body-sm text-on-surface-variant tabular-nums">
                            {inv.dueDate}
                          </td>
                          <td className="px-4 py-2.5 text-body-sm text-on-surface text-right tabular-nums">
                            {formatInrExact(inv.amountInr)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-sm font-label text-label-sm ${badgeStyle}`}
                            >
                              {inv.statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Panel: Billing History */}
        {activeTab === 'billing' && (
          <div role="tabpanel" className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-on-surface">
                Full Billing &amp; Payment Ledger
              </h3>
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {client.ledger.length} transactions · Q2–Q3 FY26
              </span>
            </div>
            <div className="overflow-x-auto rounded-sm border border-outline-variant">
              <table className="w-full text-left border-collapse">
                <thead className="bg-background border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Reference
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface text-right">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Settlement
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant bg-surface">
                  {client.ledger.map((tx) => {
                    const badgeStyle =
                      tx.settlementTone === 'success'
                        ? 'bg-success-green-container text-success-green-text'
                        : tx.settlementTone === 'danger'
                          ? 'bg-risk-red-container text-risk-red-text'
                          : 'bg-background border border-outline-variant text-on-surface-variant';
                    return (
                      <tr key={tx.reference} className="hover:bg-background">
                        <td className="px-4 py-2.5 font-mono text-mono-sm text-on-surface">
                          {tx.reference}
                        </td>
                        <td className="px-4 py-2.5 text-body-sm text-on-surface-variant tabular-nums">
                          {tx.date}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-body-sm ${
                            tx.isPayment ? 'text-success-green-text' : 'text-on-surface'
                          }`}
                        >
                          {tx.type}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-body-sm text-right tabular-nums ${
                            tx.isPayment ? 'text-success-green-text' : 'text-on-surface'
                          }`}
                        >
                          {formatInrExact(tx.amountInr)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-sm font-label text-label-sm ${badgeStyle}`}>
                            {tx.settlementLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel: Interactions */}
        {activeTab === 'interactions' && (
          <div role="tabpanel" className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-title text-title-md text-on-surface">
                Logged Client Interactions
              </h3>
              <button
                type="button"
                onClick={() => setShowInteractionForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-background hover:bg-surface-subtle font-label text-label-md text-on-surface cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-intelligence-teal" />
                <span>Log Interaction</span>
              </button>
            </div>

            {showInteractionForm && (
              <form
                onSubmit={handleInteractionSubmit}
                className="p-3.5 rounded-sm bg-teal-container border border-teal-border flex flex-col gap-2.5"
              >
                <input
                  type="text"
                  required
                  value={interactionTitle}
                  onChange={(e) => setInteractionTitle(e.target.value)}
                  placeholder="Interaction title (e.g., CFO Follow-up Call)"
                  className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-1.5 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                />
                <textarea
                  rows={2}
                  required
                  value={interactionSummary}
                  onChange={(e) => setInteractionSummary(e.target.value)}
                  placeholder="Key commitment, dispute detail, or next step..."
                  className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-1.5 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInteractionForm(false)}
                    className="px-3 py-1.5 rounded-sm bg-surface border border-outline-variant text-label-md text-on-surface-variant cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-sm bg-primary text-on-primary text-label-md cursor-pointer"
                  >
                    Save Note
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2.5">
              {client.interactions.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-sm bg-background border border-outline-variant flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-body-sm font-medium text-on-surface">{item.title}</p>
                    <p className="text-body-sm text-on-surface-variant">{item.summary}</p>
                  </div>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    {item.date}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Panel: Decisions and Outcomes */}
        {activeTab === 'decisions' && (
          <div role="tabpanel" className="p-4 flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">
              Historical Decisions &amp; Outcomes
            </h3>
            <div className="overflow-x-auto rounded-sm border border-outline-variant">
              <table className="w-full text-left border-collapse">
                <thead className="bg-background border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Decision ID
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Action Taken
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Verified Outcome
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant bg-surface">
                  {client.historicalDecisions.map((dec) => {
                    const outcomeColor =
                      dec.outcomeTone === 'success'
                        ? 'text-success-green-text'
                        : dec.outcomeTone === 'danger'
                          ? 'text-risk-red-text'
                          : dec.outcomeTone === 'warning'
                            ? 'text-warning-amber-text'
                            : 'text-on-surface-variant';
                    return (
                      <tr key={dec.decisionId} className="hover:bg-background">
                        <td className="px-4 py-2.5 font-mono text-mono-sm text-on-surface">
                          {dec.decisionId}
                        </td>
                        <td className="px-4 py-2.5 text-body-sm text-on-surface">
                          {dec.actionTaken}
                        </td>
                        <td className={`px-4 py-2.5 text-body-sm ${outcomeColor}`}>
                          {dec.verifiedOutcome}
                        </td>
                        <td className="px-4 py-2.5 text-body-sm text-on-surface-variant tabular-nums">
                          {dec.date}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Panel: Learned Experiences */}
        {activeTab === 'experiences' && (
          <div role="tabpanel" className="p-4 flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">
              Verified Hindsight Experiences ({client.name})
            </h3>
            {clientMemories.length === 0 ? (
              <div className="p-4 rounded-sm bg-background border border-outline-variant text-body-sm text-on-surface-variant">
                No dedicated Memory Center entries logged for {client.name} yet. Record outcomes in Memory Center to populate this timeline.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {clientMemories.map((mem) => {
                  const boxStyle =
                    mem.badgeTone === 'success'
                      ? 'bg-teal-container border-teal-border'
                      : mem.badgeTone === 'danger'
                        ? 'bg-risk-red-container border-risk-red'
                        : 'bg-warning-amber-container border-warning-amber';
                  const refStyle =
                    mem.badgeTone === 'success'
                      ? 'text-teal-text'
                      : mem.badgeTone === 'danger'
                        ? 'text-risk-red-text'
                        : 'text-warning-amber-text';
                  return (
                    <div key={mem.id} className={`p-3 rounded-sm border ${boxStyle}`}>
                      <span className={`font-mono text-mono-sm ${refStyle}`}>
                        {mem.id} · {mem.date}
                      </span>
                      <p className="text-body-sm text-on-surface mt-1">
                        {mem.lessonLearned ?? mem.observationNote ?? mem.situation}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Onboarding Workflow Section */}
      {showOnboarding && (
        <section className="bg-surface rounded-md border border-teal-border shadow-sm p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Manager Client Onboarding</h2>
              <p className="font-body text-body-sm text-on-surface-variant">Create the client in the database, then load two years of transaction history.</p>
            </div>
            <button type="button" onClick={() => setShowOnboarding(false)} className="px-3 py-1.5 rounded-sm border border-outline-variant text-label-md text-on-surface-variant cursor-pointer">Close</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[1, 2, 3].map((phase) => (
              <div key={phase} className={`p-3 rounded-sm border ${onboardingPhase === phase ? 'bg-teal-container border-teal-border text-teal-text' : onboardingPhase > phase ? 'bg-success-green-container border-success-green text-success-green-text' : 'bg-background border-outline-variant text-on-surface-variant'}`}>
                <span className="font-label text-label-md">Phase {phase}</span>
                <p className="font-title text-title-md mt-1">{phase === 1 ? 'Client master' : phase === 2 ? '2-year transactions' : 'Database validation'}</p>
              </div>
            ))}
          </div>

          {onboardingMessage && <div className="px-3 py-2 rounded-sm bg-success-green-container border border-success-green text-success-green-text text-body-sm">{onboardingMessage}</div>}

          {onboardingPhase === 1 && (
            <form onSubmit={handleOnboardClient} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <input aria-label="Client name" value={onboardingName} onChange={(e) => setOnboardingName(e.target.value)} placeholder="Client name" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <input aria-label="Client code" value={onboardingCode} onChange={(e) => setOnboardingCode(e.target.value)} placeholder="Client code" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <input aria-label="Industry" value={onboardingIndustry} onChange={(e) => setOnboardingIndustry(e.target.value)} placeholder="Industry" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <input aria-label="Country" value={onboardingCountry} onChange={(e) => setOnboardingCountry(e.target.value)} placeholder="Country" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <input aria-label="Credit limit INR" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="Credit limit INR" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <input aria-label="Payment terms days" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Payment terms" className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm" />
              <select aria-label="Risk level" value={onboardingRisk} onChange={(e) => setOnboardingRisk(e.target.value as any)} className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm"><option>Low Risk</option><option>Medium Risk</option><option>High Risk</option></select>
              <button type="submit" className="rounded-sm bg-primary text-on-primary px-4 py-2 font-label text-label-md cursor-pointer">Create Client in DB</button>
            </form>
          )}

          {onboardingPhase === 2 && dbClient && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-3 py-1.5 rounded-sm bg-success-green-container text-success-green-text text-label-md">{dbClient.code} · {dbClient.name}</span>
                <a href="/templates/client_onboarding_template.csv" download className="px-3 py-1.5 rounded-sm border border-outline-variant text-label-md text-on-surface">Download client template</a>
                <a href="/templates/transaction_history_template.csv" download className="px-3 py-1.5 rounded-sm border border-outline-variant text-label-md text-on-surface">Download 2-year transaction template</a>
              </div>
              <label className="border-2 border-dashed border-teal-border rounded-md p-5 text-center cursor-pointer bg-background">
                <span className="block font-title text-title-md text-on-surface">Upload transaction CSV</span>
                <span className="block text-body-sm text-on-surface-variant mt-1">Only dates within the last 24 months are accepted.</span>
                <input type="file" accept=".csv" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleTransactionImport(file); }} />
              </label>
            </div>
          )}

          {onboardingPhase === 3 && importResult && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1.5 rounded-sm bg-success-green-container text-success-green-text text-label-md">{importResult.acceptedRows} accepted</span>
                <span className="px-3 py-1.5 rounded-sm bg-risk-red-container text-risk-red-text text-label-md">{importResult.rejectedRows} rejected</span>
                <span className="px-3 py-1.5 rounded-sm bg-background border border-outline-variant text-label-md">Batch {importResult.batchId}</span>
              </div>
              <div className="overflow-x-auto border border-outline-variant rounded-sm">
                <table className="w-full text-left text-body-sm">
                  <thead className="bg-background"><tr><th className="p-2">Transaction</th><th className="p-2">Type</th><th className="p-2">Date</th><th className="p-2">Amount</th><th className="p-2">Status</th></tr></thead>
                  <tbody>{importResult.preview.map((row: any) => <tr key={`${row.row}-${row.transactionId}`} className="border-t border-outline-variant"><td className="p-2 font-mono">{row.transactionId}</td><td className="p-2">{row.transactionType}</td><td className="p-2">{row.transactionDate}</td><td className="p-2">₹{row.amountInr.toLocaleString('en-IN')}</td><td className={`p-2 ${row.status === 'Accepted' ? 'text-success-green-text' : 'text-risk-red-text'}`}>{row.status} · {row.reason}</td></tr>)}</tbody>
                </table>
              </div>
              <button type="button" onClick={() => { setShowOnboarding(false); setOnboardingPhase(1); setDbClient(null); setImportResult(null); }} className="self-start px-4 py-2 rounded-sm bg-primary text-on-primary font-label text-label-md cursor-pointer">Finish Onboarding</button>
            </div>
          )}
        </section>
      )}
    </>
  );
};
