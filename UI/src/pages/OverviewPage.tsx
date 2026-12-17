import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Brain,
  CheckCircle,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Info,
  Repeat,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { computeOverviewMetrics } from '../services/neverAgainApi';
import { NeverAgainStoreState, PageRoute } from '../types/neveragain';
import { formatInrExact, formatInrLakhs } from '../utils/formatters';

interface OverviewPageProps {
  state: NeverAgainStoreState;
  onNavigate: (route: PageRoute, clientId?: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ state, onNavigate }) => {
  const metrics = computeOverviewMetrics(state);
  const highestOverdueClient = [...state.clients].sort((a, b) => b.overdueInr - a.overdueInr)[0];
  const highRiskClients = state.clients.filter((client) => client.riskLevel === 'High Risk');
  const successfulMemory = state.memories.find((memory) => memory.isVerified && memory.badgeTone === 'success');
  const latestBilling = metrics.monthlyTotals.at(-1);
  const previousBilling = metrics.monthlyTotals.at(-2);
  const invoicedChange = latestBilling && previousBilling && previousBilling.invoicedLakhs > 0
    ? ((latestBilling.invoicedLakhs - previousBilling.invoicedLakhs) / previousBilling.invoicedLakhs) * 100
    : 0;
  const collectedChange = latestBilling && previousBilling && previousBilling.collectedLakhs > 0
    ? ((latestBilling.collectedLakhs - previousBilling.collectedLakhs) / previousBilling.collectedLakhs) * 100
    : 0;
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const maxChartLakhs = Math.max(
    12,
    ...metrics.monthlyTotals.map((m) => Math.max(m.invoicedLakhs, m.collectedLakhs))
  );

  // Baseline Jul–Dec scaling to keep Stitch proportions exact at initial load (12L max)
  const yScale = (val: number) => {
    const plotHeight = 168; // y=20 to y=188
    const clamped = Math.min(val, maxChartLakhs);
    const h = (clamped / maxChartLakhs) * plotHeight;
    return { y: 188 - h, height: Math.max(4, h) };
  };

  return (
    <>
      {/* Context & NeverAgain Data Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-body-sm text-on-surface-variant">
          Every decision teaches the next. Executive receivables exposure and Hindsight-backed collection intelligence.
        </p>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface border border-outline-variant text-label-sm text-on-surface-variant">
          <Info className="w-3.5 h-3.5 text-intelligence-teal" aria-hidden="true" />
          <span>NeverAgain Enterprise Data · INR (₹) · {state.selectedPeriod}</span>
        </span>
      </div>

      {/* 5 Executive Financial KPI Cards */}
      <section
        aria-label="Executive financial KPIs"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 items-stretch"
      >
        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Total invoiced revenue
            </span>
            <FileText className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatInrLakhs(metrics.totalInvoicedInr)}
            </span>
            <span className="font-label text-label-sm text-success-green-text tabular-nums">
              {invoicedChange >= 0 ? '+' : ''}{invoicedChange.toFixed(1)}% vs prev month
            </span>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Total collected amount
            </span>
            <CheckCircle2 className="w-4 h-4 text-success-green shrink-0" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatInrLakhs(metrics.totalCollectedInr)}
            </span>
            <span className="font-label text-label-sm text-success-green-text tabular-nums">
              {collectedChange >= 0 ? '+' : ''}{collectedChange.toFixed(1)}% vs prev month
            </span>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Outstanding receivables
            </span>
            <Clock className="w-4 h-4 text-warning-amber shrink-0" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatInrLakhs(metrics.totalOutstandingInr)}
            </span>
            <span className="font-label text-label-sm text-warning-amber-text tabular-nums">
              {formatInrLakhs(metrics.totalOutstandingInr)} current balance
            </span>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Overdue receivables
            </span>
            <AlertTriangle className="w-4 h-4 text-risk-red shrink-0" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-lg text-risk-red-text tabular-nums">
              {formatInrLakhs(metrics.totalOverdueInr)}
            </span>
            <span className="font-label text-label-sm text-risk-red-text tabular-nums">
              {metrics.overduePct}% of outstanding
            </span>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Clients requiring review
            </span>
            <ShieldAlert className="w-4 h-4 text-risk-red shrink-0" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {metrics.clientsRequiringReview}
            </span>
            <span className="font-label text-label-sm text-risk-red-text tabular-nums">
              {highRiskClients.length} high-risk client{highRiskClients.length === 1 ? '' : 's'}
            </span>
          </div>
        </article>
      </section>

      {/* Charts Row: Monthly Invoiced vs Collected + AR Aging */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Grouped Bar Chart (7 cols) */}
        <article className="xl:col-span-7 bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Monthly invoiced vs. collected amounts
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Jul – Dec 2026 billing cycles (₹ in lakhs)
              </p>
            </div>
            <div className="flex items-center gap-4">
              {hoveredMonthIdx !== null && metrics.monthlyTotals[hoveredMonthIdx] && (
                <span className="font-mono text-mono-sm text-on-surface bg-background border border-outline-variant px-2 py-0.5 rounded-sm tabular-nums">
                  {metrics.monthlyTotals[hoveredMonthIdx].month}: Inv ₹
                  {metrics.monthlyTotals[hoveredMonthIdx].invoicedLakhs}L · Col ₹
                  {metrics.monthlyTotals[hoveredMonthIdx].collectedLakhs}L
                </span>
              )}
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary inline-block" />
                <span className="font-label text-label-sm text-on-surface-variant">Invoiced</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-intelligence-teal inline-block" />
                <span className="font-label text-label-sm text-on-surface-variant">Collected</span>
              </div>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 600 220"
              className="w-full h-52"
              role="img"
              aria-label="Grouped bar chart of monthly invoiced versus collected amounts from July to December 2026"
            >
              {/* Gridlines */}
              <line x1="40" y1="20" x2="585" y2="20" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="40" y1="62" x2="585" y2="62" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="40" y1="104" x2="585" y2="104" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="40" y1="146" x2="585" y2="146" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="40" y1="188" x2="585" y2="188" stroke="#CBD5E1" />

              {/* Y-Axis Labels */}
              <text x="32" y="24" textAnchor="end" fontSize="11" fill="#64748B">
                ₹{Math.round(maxChartLakhs)}L
              </text>
              <text x="32" y="66" textAnchor="end" fontSize="11" fill="#64748B">
                ₹{Math.round(maxChartLakhs * 0.75)}L
              </text>
              <text x="32" y="108" textAnchor="end" fontSize="11" fill="#64748B">
                ₹{Math.round(maxChartLakhs * 0.5)}L
              </text>
              <text x="32" y="150" textAnchor="end" fontSize="11" fill="#64748B">
                ₹{Math.round(maxChartLakhs * 0.25)}L
              </text>
              <text x="32" y="192" textAnchor="end" fontSize="11" fill="#64748B">
                ₹0
              </text>

              {metrics.monthlyTotals.map((item, idx) => {
                const baseX = 65 + idx * 90;
                const invBar = yScale(item.invoicedLakhs);
                const colBar = yScale(item.collectedLakhs);
                const isHovered = hoveredMonthIdx === idx;
                return (
                  <g
                    key={item.month}
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={baseX - 6}
                      y={16}
                      width="60"
                      height="176"
                      rx="4"
                      fill={isHovered ? '#F1F5F9' : 'transparent'}
                    />
                    <rect
                      x={baseX}
                      y={invBar.y}
                      width="22"
                      height={invBar.height}
                      rx="3"
                      fill="#0F172A"
                    />
                    <rect
                      x={baseX + 26}
                      y={colBar.y}
                      width="22"
                      height={colBar.height}
                      rx="3"
                      fill="#0D9488"
                    />
                    <text
                      x={baseX + 24}
                      y="208"
                      textAnchor="middle"
                      fontSize="11"
                      fill={isHovered ? '#0F172A' : '#64748B'}
                      fontWeight={isHovered ? '600' : '400'}
                    >
                      {item.month}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </article>

        {/* Accounts Receivable Aging Chart (5 cols) */}
        <article className="xl:col-span-5 bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Accounts receivable aging
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {formatInrLakhs(metrics.totalOutstandingInr)} total outstanding across buckets
              </p>
            </div>
            <span className="font-label text-label-sm px-2 py-0.5 rounded-sm bg-risk-red-container text-risk-red-text tabular-nums whitespace-nowrap">
              {metrics.overduePct}% overdue
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {metrics.arBuckets.map((bucket) => {
              const barColorClass =
                bucket.barTone === 'teal'
                  ? 'bg-intelligence-teal'
                  : bucket.barTone === 'primary'
                    ? 'bg-primary'
                    : bucket.barTone === 'warning'
                      ? 'bg-warning-amber'
                      : 'bg-risk-red';

              const textColorClass =
                bucket.textTone === 'warning'
                  ? 'text-warning-amber-text'
                  : bucket.textTone === 'danger'
                    ? 'text-risk-red-text'
                    : 'text-on-surface';

              return (
                <div key={bucket.label} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-on-surface">{bucket.label}</span>
                    <span className={`font-medium tabular-nums ${textColorClass}`}>
                      ₹{bucket.amountLakhs.toFixed(1)} lakh
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-background overflow-hidden border border-outline-variant">
                    <div
                      className={`h-full rounded-full ${barColorClass}`}
                      style={{ width: `${bucket.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      {/* AI Intelligence Panel + Learning Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* AI Intelligence Panel (8 cols) */}
        <article className="xl:col-span-8 bg-surface rounded-md border border-outline-variant p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">
                AI Decision Intelligence Brief
              </h2>
            </div>
            <span className="font-label text-label-sm px-2 py-0.5 rounded-sm bg-teal-container text-teal-text border border-teal-border whitespace-nowrap">
              Hindsight Memory Active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3 rounded-sm bg-background border border-outline-variant">
              <div className="flex items-center gap-1.5 mb-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-risk-red shrink-0" aria-hidden="true" />
                <h3 className="font-label text-label-md text-on-surface">
                  Emerging payment risks
                </h3>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                {highestOverdueClient
                  ? `${highestOverdueClient.name} has the largest overdue balance at ${formatInrLakhs(highestOverdueClient.overdueInr)} with an average delay of ${highestOverdueClient.avgDelayDays} days.`
                  : 'No overdue client risk was found in the current database.'}
              </p>
            </div>

            <div className="p-3 rounded-sm bg-background border border-outline-variant">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Repeat className="w-3.5 h-3.5 text-warning-amber shrink-0" aria-hidden="true" />
                <h3 className="font-label text-label-md text-on-surface">
                  Recurring client billing issues
                </h3>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                {highRiskClients.length > 0
                  ? `${highRiskClients.map((client) => client.name).slice(0, 3).join(', ')} require closer invoice and commitment review.`
                  : 'No high-risk recurring billing pattern is active in the current client set.'}
              </p>
            </div>

            <div className="p-3 rounded-sm bg-background border border-outline-variant">
              <div className="flex items-center gap-1.5 mb-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-success-green shrink-0" aria-hidden="true" />
                <h3 className="font-label text-label-md text-on-surface">
                  Previously successful interventions
                </h3>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                {successfulMemory
                  ? `${successfulMemory.clientName}: ${successfulMemory.lessonLearned ?? successfulMemory.outcome ?? 'Verified intervention retained.'}`
                  : 'No verified intervention is retained yet. Record a verified outcome to build this playbook.'}
              </p>
            </div>

            <div className="p-3 rounded-sm bg-teal-container border border-teal-border">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Compass className="w-3.5 h-3.5 text-teal-text shrink-0" aria-hidden="true" />
                <h3 className="font-label text-label-md text-teal-text">
                  Recommended management actions
                </h3>
              </div>
              <p className="font-body text-body-sm text-on-surface">
                {highestOverdueClient
                  ? `Prioritize ${highestOverdueClient.name} for ledger verification and require signed PO or UAT evidence before discretionary credit extension.`
                  : 'Review current invoice evidence before approving any discretionary credit extension.'}
              </p>
            </div>
          </div>
        </article>

        {/* Learning Activity (4 cols) */}
        <article className="xl:col-span-4 bg-surface rounded-md border border-outline-variant p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-outline-variant">
              <h2 className="font-title text-title-md text-on-surface">Learning Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate('memory-center')}
                className="font-label text-label-md text-teal-text hover:underline cursor-pointer"
              >
                Memory Center
              </button>
            </div>

            <ul className="flex flex-col gap-3">
              {state.learningActivity.length === 0 && (
                <li className="p-3 rounded-sm bg-background border border-outline-variant text-body-sm text-on-surface-variant">
                  Load a billing cycle or record an outcome to create learning activity.
                </li>
              )}
              {state.learningActivity.slice(0, 4).map((item) => {
                const dotColor =
                  item.dotTone === 'success'
                    ? 'bg-success-green'
                    : item.dotTone === 'teal'
                      ? 'bg-intelligence-teal'
                      : 'bg-warning-amber';

                return (
                  <li key={item.id} className="flex items-start gap-2.5">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                    <div>
                      <p className="font-body text-body-sm text-on-surface">
                        {item.titlePrefix}
                        <span className="font-medium">{item.clientName}</span>
                        {item.titleSuffix}
                      </p>
                      <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                        {item.refCode} · {item.date}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </article>
      </section>

      {/* Client Risk Intelligence Table */}
      <section className="bg-surface rounded-md border border-outline-variant shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-title text-title-md text-on-surface">
              Client Risk Intelligence
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Click any client row to inspect their Client DNA and billing history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('decision-studio')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-background text-on-surface hover:bg-surface-subtle font-label text-label-md transition-colors duration-150 cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-intelligence-teal" aria-hidden="true" />
            <span>Open Decision Studio</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-background border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant">
                  Client name
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant text-right">
                  Monthly billing
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant text-right">
                  Outstanding
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant text-right">
                  Overdue
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant text-right">
                  Avg delay
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant">
                  Payment trend
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant">
                  Risk level
                </th>
                <th scope="col" className="px-4 py-2.5 text-label-md font-label text-on-surface-variant">
                  Recommended action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {state.clients.map((client) => {
                const trendClass =
                  client.paymentTrendTone === 'danger'
                    ? 'text-risk-red-text'
                    : client.paymentTrendTone === 'warning'
                      ? 'text-warning-amber-text'
                      : client.paymentTrendTone === 'success'
                        ? 'text-success-green-text'
                        : 'text-on-surface-variant';

                const overdueClass =
                  client.overdueInr === 0
                    ? 'text-success-green-text'
                    : client.riskLevel === 'High Risk'
                      ? 'text-risk-red-text font-medium'
                      : client.riskLevel === 'Medium Risk'
                        ? 'text-warning-amber-text font-medium'
                        : 'text-on-surface';

                const riskBadgeClass =
                  client.riskLevel === 'High Risk'
                    ? 'bg-risk-red-container text-risk-red-text'
                    : client.riskLevel === 'Medium Risk'
                      ? 'bg-warning-amber-container text-warning-amber-text'
                      : 'bg-success-green-container text-success-green-text';

                return (
                  <tr
                    key={client.id}
                    tabIndex={0}
                    onClick={() => onNavigate('client-intelligence', client.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate('client-intelligence', client.id);
                      }
                    }}
                    className="hover:bg-background transition-colors duration-150 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-medium text-body-sm text-on-surface">
                      <span className="hover:text-teal-text">{client.name}</span>
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                      {formatInrExact(client.monthlyBillingInr)}
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                      {formatInrExact(client.outstandingInr)}
                    </td>
                    <td className={`px-4 py-3 text-body-sm text-right tabular-nums ${overdueClass}`}>
                      {formatInrExact(client.overdueInr)}
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                      {client.avgDelayDays} days
                    </td>
                    <td className={`px-4 py-3 text-body-sm ${trendClass}`}>
                      {client.paymentTrend}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-label-sm whitespace-nowrap ${riskBadgeClass}`}
                      >
                        {client.riskLevel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-body-sm text-on-surface-variant">
                      {client.recommendedAction}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};
