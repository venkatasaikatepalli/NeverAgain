import { INITIAL_AR_AGING_BUCKETS, INITIAL_STORE_STATE, NEVERAGAIN_CSV_DATASET } from '../data/mockData';
import {
  ArAgingBucket,
  ClientRecord,
  DecisionEvaluationRequest,
  DecisionEvaluationResponse,
  HindsightConfiguration,
  HumanDecisionChoice,
  MemoryExperience,
  NeverAgainStoreState,
  UploadedPreviewRow,
} from '../types/neveragain';
import { formatInrCompactL, formatInrExact } from '../utils/formatters';

const STORAGE_KEY = 'neveragain_workspace_state_v1';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `API request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function normalizeWorkspaceState(candidate?: Partial<NeverAgainStoreState> | null, dbAuthoritative = false): NeverAgainStoreState {
  const seed = structuredClone(INITIAL_STORE_STATE);
  const seedByClientId = new Map(seed.clients.map((client) => [client.id, client]));
  const candidateClients = Array.isArray(candidate?.clients) ? candidate.clients : [];
  const candidateByClientId = new Map(candidateClients.map((client) => [client.id, client]));

  const mergedClients = dbAuthoritative
    ? candidateClients
    : seed.clients.map((seedClient) => ({
        ...seedClient,
        ...(candidateByClientId.get(seedClient.id) ?? {}),
      }));

  for (const candidateClient of dbAuthoritative ? [] : candidateClients) {
    if (!seedByClientId.has(candidateClient.id)) mergedClients.push(candidateClient);
  }

  return {
    ...seed,
    ...(candidate ?? {}),
    clients: mergedClients,
    memories: Array.isArray(candidate?.memories) ? candidate.memories : seed.memories,
    learningActivity: Array.isArray(candidate?.learningActivity) ? candidate.learningActivity : seed.learningActivity,
    pendingDecisions: Array.isArray(candidate?.pendingDecisions) ? candidate.pendingDecisions : seed.pendingDecisions,
    uploadedPreviewRows: Array.isArray(candidate?.uploadedPreviewRows) ? candidate.uploadedPreviewRows : seed.uploadedPreviewRows,
    previousImports: Array.isArray(candidate?.previousImports) ? candidate.previousImports : seed.previousImports,
    settings: { ...seed.settings, ...(candidate?.settings ?? {}) },
  };
}

export function loadWorkspaceState(): NeverAgainStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeWorkspaceState(INITIAL_STORE_STATE);
    return normalizeWorkspaceState(JSON.parse(raw) as Partial<NeverAgainStoreState>);
  } catch {
    return normalizeWorkspaceState(INITIAL_STORE_STATE);
  }
}

export function saveWorkspaceState(state: NeverAgainStoreState): void {
  const normalized = normalizeWorkspaceState(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetWorkspaceState(): NeverAgainStoreState {
  const fresh = structuredClone(INITIAL_STORE_STATE);
  saveWorkspaceState(fresh);
  return fresh;
}

export function computeOverviewMetrics(state: NeverAgainStoreState) {
  const totalInvoicedInr = state.clients.reduce((sum, c) => sum + c.totalInvoicedInr, 0);
  const totalCollectedInr = state.clients.reduce((sum, c) => sum + c.totalCollectedInr, 0);
  const totalOutstandingInr = state.clients.reduce((sum, c) => sum + c.outstandingInr, 0);
  const totalOverdueInr = state.clients.reduce((sum, c) => sum + c.overdueInr, 0);
  const clientsRequiringReview = state.clients.filter(
    (c) =>
      c.riskLevel === 'High Risk' ||
      c.avgDelayDays >= state.settings.highRiskDelayTriggerDays ||
      c.outstandingInr >= state.settings.cfoReviewThresholdInr
  ).length;

  const overduePct =
    totalOutstandingInr > 0 ? Number(((totalOverdueInr / totalOutstandingInr) * 100).toFixed(1)) : 0;

  const monthlyTotals = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, idx) => {
    const invoicedLakhs = Number(
      state.clients.reduce((sum, c) => sum + ((c.series6m?.[idx]?.invoicedLakhs) ?? 0), 0).toFixed(1)
    );
    const collectedLakhs = Number(
      state.clients.reduce((sum, c) => sum + ((c.series6m?.[idx]?.collectedLakhs) ?? 0), 0).toFixed(1)
    );
    return { month, invoicedLakhs, collectedLakhs };
  });

  const currentOutstandingLakhs = totalOutstandingInr / 100000;
  const overdueLakhs = totalOverdueInr / 100000;
  const due0To30 = Number(Math.max(0, currentOutstandingLakhs - overdueLakhs * 0.75).toFixed(1));
  const due31To60 = Number((overdueLakhs * 0.45).toFixed(1));
  const due61To90 = Number((overdueLakhs * 0.30).toFixed(1));
  const dueOver90 = Number((overdueLakhs * 0.25).toFixed(1));
  const totalBucketLakhs = due0To30 + due31To60 + due61To90 + dueOver90;
  const pct = (amount: number) => totalBucketLakhs > 0 ? Number(((amount / totalBucketLakhs) * 100).toFixed(1)) : 0;
  const arBuckets: ArAgingBucket[] = [
    { label: '0–30 days', amountLakhs: due0To30, percentage: pct(due0To30), barTone: 'teal', textTone: 'neutral' },
    { label: '31–60 days', amountLakhs: due31To60, percentage: pct(due31To60), barTone: 'primary', textTone: 'neutral' },
    { label: '61–90 days', amountLakhs: due61To90, percentage: pct(due61To90), barTone: 'warning', textTone: 'warning' },
    { label: 'Over 90 days', amountLakhs: dueOver90, percentage: pct(dueOver90), barTone: 'danger', textTone: 'danger' },
  ];

  const verifiedCount = state.memories.filter((m) => m.isVerified).length;

  return {
    totalInvoicedInr,
    totalCollectedInr,
    totalOutstandingInr,
    totalOverdueInr,
    clientsRequiringReview,
    overduePct,
    monthlyTotals,
    arBuckets,
    verifiedExperiencesCount: verifiedCount,
  };
}

export function evaluateDecisionApi(
  state: NeverAgainStoreState,
  req: DecisionEvaluationRequest
): DecisionEvaluationResponse {
  const client: ClientRecord =
    state.clients.find((c) => c.id === req.clientId) ?? state.clients[0];

  const openOutstandingInr = client.outstandingInr;
  const proposedAmountInr = Math.max(0, req.proposedAmountInr);
  const totalExposureInr = openOutstandingInr + proposedAmountInr;
  const exceedsCfoThreshold = totalExposureInr >= state.settings.cfoReviewThresholdInr;
  const clientMemories = state.memories.filter((m) => m.clientId === client.id && (m.isVerified || !state.settings.separateUnverifiedObservations));

  const isHighRisk =
    client.riskLevel === 'High Risk' ||
    client.avgDelayDays >= state.settings.highRiskDelayTriggerDays;
  const isMediumRisk = client.riskLevel === 'Medium Risk';

  const memoryRefs = client.dnaObservations.slice(0, 2).map((d) => d.refCode);
  const invoiceRefs = client.invoices.slice(0, 2).map((inv) => inv.invoiceId);

  const primarySuccess =
    client.dnaObservations.find((d) => d.tone === 'success') ?? client.dnaObservations[0];
  const primaryFailure =
    client.dnaObservations.find((d) => d.tone === 'danger') ?? client.dnaObservations[client.dnaObservations.length - 1];

  const dataOnlyRisk = isHighRisk
    ? 'Medium Risk'
    : isMediumRisk
      ? 'Low Risk'
      : 'Low Risk';
  const dataOnlyRec = isHighRisk
    ? 'Approve Standard Credit'
    : 'Approve Request';

  const hindsightRisk = isHighRisk
    ? 'High Risk (Escalated)'
    : isMediumRisk
      ? exceedsCfoThreshold
        ? 'Medium-High Risk'
        : 'Medium Risk'
      : 'Low Risk';

  const hindsightRec = isHighRisk
    ? 'Approve with Conditions'
    : isMediumRisk
      ? 'Approve with Milestone Check'
      : 'Approve Standard Terms';

  const whatChangedText = isHighRisk
    ? `Data Only sees ${formatInrCompactL(openOutstandingInr)} outstanding and suggests standard credit approval with a 15-day reminder. Hindsight Memory recalls prior commitments and dispute patterns for ${client.name} (${memoryRefs.join(', ')}), shifting the recommendation to conditional approval.`
    : `Data Only sees ${formatInrCompactL(openOutstandingInr)} open balance with ${client.avgDelayDays}-day average delay. Hindsight Memory confirms ${clientMemories.length > 0 ? clientMemories[0].lessonLearned || clientMemories[0].situation : `${client.name} responds reliably to structured milestone packs`}, calibrating terms accordingly.`;

  return {
    clientId: client.id,
    clientName: client.name,
    openOutstandingInr,
    proposedAmountInr,
    totalExposureInr,
    dataOnly: {
      riskLevel: dataOnlyRisk,
      riskTone: isHighRisk ? 'warning' : 'success',
      riskSubtext: 'Based on current ledger only',
      recommendedDecision: dataOnlyRec,
      recommendedSubtext: 'Set 15-day automated reminder',
      summaryBannerTitle: 'Data-Only Baseline (No Hindsight Memory)',
      summaryBannerText: `Evaluated strictly on current ledger balances (${formatInrCompactL(openOutstandingInr)} outstanding, ${client.avgDelayDays}-day average delay) without organizational memory of prior dunning or dispute patterns.`,
      currentDataObservations: [
        `${formatInrExact(client.overdueInr)} overdue across active invoices.`,
        `Average payment delay is ${client.avgDelayDays} days (${client.paymentTrend}).`,
      ],
      relevantHistoricalExperiences: [],
      successfulInterventions: {
        text: 'No historical intervention playbook loaded in Data-Only mode.',
        ref: '—',
      },
      failedInterventions: {
        text: 'Historical failure patterns omitted in Data-Only baseline.',
        ref: '—',
      },
      alternativeActions: `Proceed with standard ${req.decisionType.toLowerCase()} subject to automated 15-day reminder.`,
      missingInformation: 'Historical commitment track record not queried.',
      evidenceReferences: invoiceRefs.map((code) => ({ code, isMemory: false })),
    },
    hindsightMemory: {
      riskLevel: hindsightRisk,
      riskTone: isHighRisk ? 'danger' : isMediumRisk ? 'warning' : 'success',
      riskSubtext: isHighRisk
        ? 'Upgraded from Medium via Memory'
        : exceedsCfoThreshold
          ? `Exceeds ${formatInrCompactL(state.settings.cfoReviewThresholdInr)} CFO threshold`
          : 'Calibrated by verified Memory',
      recommendedDecision: hindsightRec,
      recommendedSubtext: isHighRisk
        ? 'Require 50% advance + UAT'
        : isMediumRisk
          ? 'Attach sprint sign-off pack'
          : 'Maintain current net terms',
      summaryBannerTitle: 'What changed because of memory?',
      summaryBannerText: whatChangedText,
      currentDataObservations: [
        `${formatInrExact(client.overdueInr)} overdue (${client.invoices.filter((i) => i.statusTone === 'danger').length} overdue invoices).`,
        `Total exposure reaches ${formatInrExact(totalExposureInr)} (${client.paymentTrend}).`,
      ],
      relevantHistoricalExperiences: client.dnaObservations.slice(0, 2).map((d) => ({
        ref: d.refCode,
        text: d.text,
      })),
      successfulInterventions: {
        text: primarySuccess?.text ?? client.aiNextAction.summary,
        ref: primarySuccess?.refCode ?? 'EXP-2026-091',
      },
      failedInterventions: {
        text: primaryFailure?.text ?? 'Automated dunning alone failed to resolve dispute holds.',
        ref: primaryFailure?.refCode ?? 'EXP-2026-067',
      },
      alternativeActions:
        client.id === 'vertex-solutions'
          ? 'Hold Phase 2 sprint start until INV-2026-0798 (₹1.35L) is settled in full.'
          : client.aiNextAction.summary,
      missingInformation:
        req.additionalContext.trim() ||
        'Written PO amendment and signed Phase UAT confirmation.',
      evidenceReferences: [
        ...invoiceRefs.map((code) => ({ code, isMemory: false })),
        ...memoryRefs.map((code) => ({ code, isMemory: true })),
      ],
    },
  };
}

export function parseCsvIngestion(
  csvText: string,
  fileName: string
): {
  previewRows: UploadedPreviewRow[];
  totalRows: number;
  acceptedCount: number;
  rejectedCount: number;
  duplicateIdsCount: number;
  invalidDatesCount: number;
  missingValuesCount: number;
  acceptedTotalInr: number;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return {
      previewRows: [],
      totalRows: 0,
      acceptedCount: 0,
      rejectedCount: 0,
      duplicateIdsCount: 0,
      invalidDatesCount: 0,
      missingValuesCount: 0,
      acceptedTotalInr: 0,
    };
  }

  const seenIds = new Set<string>();
  const previewRows: UploadedPreviewRow[] = [];
  let acceptedCount = 0;
  let duplicateIdsCount = 0;
  let invalidDatesCount = 0;
  let missingValuesCount = 0;
  let acceptedTotalInr = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const invoiceId = cols[0] || `ROW-${i}`;
    const clientName = cols[1] || '';
    const dueDate = cols[2] || '';
    const amountInr = Number.parseFloat((cols[3] || '0').replace(/[^0-9.]/g, '')) || 0;

    const isMissingClient = !clientName;
    const isDuplicate = seenIds.has(invoiceId);
    const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) && !Number.isNaN(Date.parse(dueDate));

    seenIds.add(invoiceId);

    if (isMissingClient) {
      missingValuesCount += 1;
      previewRows.push({
        invoiceId,
        clientName: '— (Missing)',
        dueDate: dueDate || '—',
        amountInr,
        validationStatus: 'Missing Required Client',
        statusTone: 'danger',
        isMissingClient: true,
      });
    } else if (isDuplicate) {
      duplicateIdsCount += 1;
      previewRows.push({
        invoiceId,
        clientName,
        dueDate,
        amountInr,
        validationStatus: 'Duplicate Invoice ID',
        statusTone: 'danger',
      });
    } else if (!isValidDate) {
      invalidDatesCount += 1;
      previewRows.push({
        invoiceId,
        clientName,
        dueDate,
        amountInr,
        validationStatus: 'Invalid Date Warning',
        statusTone: 'warning',
        hasInvalidDate: true,
      });
    } else {
      acceptedCount += 1;
      acceptedTotalInr += amountInr;
      previewRows.push({
        invoiceId,
        clientName,
        dueDate,
        amountInr,
        validationStatus: 'Accepted',
        statusTone: 'success',
      });
    }
  }

  return {
    previewRows: previewRows.slice(0, 8),
    totalRows: lines.length - 1,
    acceptedCount,
    rejectedCount: duplicateIdsCount + invalidDatesCount + missingValuesCount,
    duplicateIdsCount,
    invalidDatesCount,
    missingValuesCount,
    acceptedTotalInr,
  };
}

export function getNeverAgainCsvText(): string {
  return NEVERAGAIN_CSV_DATASET;
}

export function recordHumanDecisionInState(
  state: NeverAgainStoreState,
  params: {
    clientId: string;
    decisionType: DecisionEvaluationRequest['decisionType'];
    proposedAmountInr: number;
    choice: HumanDecisionChoice;
  }
): { nextState: NeverAgainStoreState; decisionId: string } {
  const client = state.clients.find((c) => c.id === params.clientId) ?? state.clients[0];
  const decisionNum = 95 + state.pendingDecisions.length;
  const decisionId = `DEC-2026-0${decisionNum}`;
  const todayStr = '16 Dec 2026';

  const newPending = {
    id: decisionId,
    label: `${decisionId} — ${client.name} (${params.decisionType})`,
    clientId: client.id,
    clientName: client.name,
    decisionType: params.decisionType,
    choice: params.choice,
    proposedAmountInr: params.proposedAmountInr,
    date: todayStr,
  };

  const updatedClients = state.clients.map((c) => {
    if (c.id !== client.id) return c;
    return {
      ...c,
      historicalDecisions: [
        {
          decisionId,
          actionTaken: `${params.choice}: ${params.decisionType} (${formatInrExact(params.proposedAmountInr)})`,
          verifiedOutcome: 'Recorded — pending settlement verification',
          outcomeTone: 'neutral' as const,
          date: todayStr,
        },
        ...c.historicalDecisions,
      ],
    };
  });

  const nextState: NeverAgainStoreState = {
    ...state,
    clients: updatedClients,
    pendingDecisions: [newPending, ...state.pendingDecisions],
    experiencesRecalledCount: state.experiencesRecalledCount + 2,
  };

  saveWorkspaceState(nextState);
  return { nextState, decisionId };
}

export function recordOutcomeInState(
  state: NeverAgainStoreState,
  params: {
    relatedDecisionLabel: string;
    actualOutcome: string;
    amountRecoveredInr: number;
    financialImpact: string;
    verificationStatus: string;
    outcomeDescription: string;
    supportingEvidence: string;
  }
): { nextState: NeverAgainStoreState; memoryId: string } {
  const isVerified = params.verificationStatus.startsWith('Verified');
  const nextIndex = 149 + state.memories.length;
  const memoryId = isVerified ? `EXP-2026-${nextIndex}` : `OBS-2026-0${40 + state.memories.length}`;
  const todayStr = '16 Dec 2026';

  const matchedClient =
    state.clients.find((c) => params.relatedDecisionLabel.includes(c.name)) ?? state.clients[0];

  const isSuccess =
    params.actualOutcome === 'Recovered in full' || params.actualOutcome === 'Partial recovery';

  const newMemory: MemoryExperience = {
    id: memoryId,
    clientId: matchedClient.id,
    clientName: matchedClient.name,
    date: todayStr,
    categories: isVerified
      ? [isSuccess ? 'successful' : 'failed', 'client']
      : ['org'],
    badgeLabel: isVerified ? 'Verified Outcome' : 'Unverified Observation',
    badgeTone: isVerified ? (isSuccess ? 'success' : 'danger') : 'warning',
    situation: `${params.relatedDecisionLabel.split('—')[0].trim()} governance follow-up (${params.supportingEvidence}).`,
    decision: params.actualOutcome,
    outcome: `${params.outcomeDescription} (${params.financialImpact})`,
    lessonLearned: isVerified
      ? `Verified ledger evidence (${params.supportingEvidence}) confirms ${params.actualOutcome.toLowerCase()}.`
      : undefined,
    statusNote: !isVerified
      ? 'Pending ledger / UTR verification before promotion to verified memory.'
      : undefined,
    isVerified,
  };

  const updatedClients = state.clients.map((c) => {
    if (c.id !== matchedClient.id) return c;
    const recoveredDelta = isVerified && isSuccess ? Math.min(params.amountRecoveredInr, c.overdueInr) : 0;
    return {
      ...c,
      totalCollectedInr: c.totalCollectedInr + recoveredDelta,
      outstandingInr: Math.max(0, c.outstandingInr - recoveredDelta),
      overdueInr: Math.max(0, c.overdueInr - recoveredDelta),
    };
  });

  const newActivity = {
    id: `act-${Date.now()}`,
    dotTone: (isVerified ? (isSuccess ? 'success' : 'teal') : 'warning') as 'success' | 'teal' | 'warning',
    titlePrefix: isVerified ? 'Retained verified outcome for ' : 'Logged observation for ',
    clientName: matchedClient.name,
    titleSuffix: ` (${formatInrCompactL(params.amountRecoveredInr)})`,
    refCode: memoryId,
    date: todayStr,
  };

  const nextState: NeverAgainStoreState = {
    ...state,
    clients: updatedClients,
    memories: [newMemory, ...state.memories],
    learningActivity: [newActivity, ...state.learningActivity.slice(0, 4)],
    lessonsLearnedCount: isVerified ? state.lessonsLearnedCount + 1 : state.lessonsLearnedCount,
  };

  saveWorkspaceState(nextState);
  return { nextState, memoryId };
}

export function saveSettingsInState(
  state: NeverAgainStoreState,
  newSettings: HindsightConfiguration
): NeverAgainStoreState {
  const nextState: NeverAgainStoreState = {
    ...state,
    settings: newSettings,
  };
  saveWorkspaceState(nextState);
  return nextState;
}

export async function fetchWorkspaceState(): Promise<NeverAgainStoreState | null> {
  try {
    const remote = await apiRequest<NeverAgainStoreState>('/workspace/');
    if (!remote || !Object.keys(remote).length) return null;

    return normalizeWorkspaceState(remote, true);
  } catch {
    return null;
  }
}

export interface TestSuiteEvent {
  clientName: string;
  clientCode: string;
  billingCycle: string;
  status: string;
  invoicesIndexed: number;
  paymentsIndexed: number;
  hindsight: Record<string, unknown>;
  recall: Record<string, unknown>;
}

export interface TestSuiteStatus {
  runId: string | null;
  status: string;
  totalSteps: number;
  completedSteps: number;
  progressPct: number;
  latestEvent: TestSuiteEvent | null;
  events: TestSuiteEvent[];
}

export async function startTestSuite(): Promise<TestSuiteStatus> {
  return apiRequest<TestSuiteStatus>('/test-suite/start/', { method: 'POST' });
}

export async function nextTestSuiteStep(): Promise<TestSuiteStatus> {
  return apiRequest<TestSuiteStatus>('/test-suite/next/', { method: 'POST' });
}

export async function getTestSuiteStatus(): Promise<TestSuiteStatus> {
  return apiRequest<TestSuiteStatus>('/test-suite/status/');
}

export interface DataLoadingCycle {
  billingCycle: string;
  loaded: boolean;
  invoiceCount: number;
  paymentCount: number;
}

export interface DataLoadingClient {
  clientId: string;
  clientCode: string;
  clientName: string;
  riskLevel: string;
  loadedCycles: number;
  transactionCount: number;
  observationCount: number;
  interactionCount: number;
  decisionCount: number;
  outcomeCount: number;
  learningCount: number;
  hindsightEventCount: number;
  hindsightSyncedCount: number;
  cycles: DataLoadingCycle[];
}

export interface DataLoadingStatus {
  status: string;
  clientCount: number;
  totalLoadedCycles: number;
  hindsight: {
    status: string;
    namespace: string;
    indexedEvents: number;
    syncedEvents: number;
    localFallbackEvents: number;
    observationCount: number;
    interactionCount: number;
    decisionCount: number;
    outcomeCount: number;
    learningCount: number;
    aiValidatedEvents: number;
    latest: Array<{ clientName: string; billingCycle: string; status: string; hindsight: Record<string, unknown>; recall: Record<string, unknown>; aiValidation: Record<string, unknown> }>;
  };
  clients: DataLoadingClient[];
}

export async function getDataLoadingStatus(): Promise<DataLoadingStatus> {
  return apiRequest<DataLoadingStatus>('/loading/status/');
}

export async function loadBillingCycle(clientId: string, billingCycle: string): Promise<any> {
  return apiRequest('/loading/cycle/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, billingCycle }),
  });
}

export async function loadAllBillingCycles(clientId: string): Promise<any> {
  return apiRequest('/loading/cycle/full/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId }),
  });
}

export async function resetNeverAgainRemote(): Promise<{ status: string; clients: number }> {
  return apiRequest<{ status: string; clients: number }>('/reset/', {
    method: 'POST',
  });
}

export async function persistWorkspaceState(state: NeverAgainStoreState): Promise<void> {
  const normalized = normalizeWorkspaceState(state);
  await apiRequest('/workspace/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(normalized),
  });
}

export async function listRecordedDecisionsRemote(): Promise<Array<{
  id: string;
  label: string;
  clientId: string;
  clientName: string;
  decisionType: DecisionEvaluationRequest['decisionType'];
  choice: HumanDecisionChoice;
  proposedAmountInr: number;
  date: string;
}>> {
  return apiRequest('/decisions/');
}

export async function evaluateDecisionRemote(req: DecisionEvaluationRequest): Promise<DecisionEvaluationResponse> {
  return apiRequest<DecisionEvaluationResponse>('/decisions/evaluate/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
}

export async function recordHumanDecisionRemote(params: {
  clientId: string;
  decisionType: DecisionEvaluationRequest['decisionType'];
  proposedAmountInr: number;
  choice: HumanDecisionChoice;
}): Promise<{ decisionId: string; state: NeverAgainStoreState }> {
  return apiRequest('/decisions/record/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export async function recordOutcomeRemote(params: {
  relatedDecisionLabel: string;
  actualOutcome: string;
  amountRecoveredInr: number;
  financialImpact: string;
  verificationStatus: string;
  outcomeDescription: string;
  supportingEvidence: string;
}): Promise<{ memoryId: string; state: NeverAgainStoreState }> {
  return apiRequest('/outcomes/record/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export async function stageCsvRemote(file: File): Promise<{
  fileName: string;
  totalRows: number;
  acceptedCount: number;
  rejectedCount: number;
  duplicateIdsCount: number;
  invalidDatesCount: number;
  missingValuesCount: number;
  previewRows: UploadedPreviewRow[];
}> {
  const form = new FormData();
  form.append('file', file);
  return apiRequest('/imports/csv/', { method: 'POST', body: form });
}

export interface DbClientAccount {
  clientId: string;
  code: string;
  name: string;
  industry: string;
  country: string;
  creditLimitInr: number;
  paymentTermsDays: number;
  riskLevel: 'Low Risk' | 'Medium Risk' | 'High Risk';
  active: boolean;
  totalInvoicedInr?: number;
  totalCollectedInr?: number;
  outstandingInr?: number;
  transactionCount?: number;
}

export async function onboardClientDb(payload: {
  name: string; code: string; industry: string; country: string;
  creditLimitInr: number; paymentTermsDays: number;
  riskLevel: 'Low Risk' | 'Medium Risk' | 'High Risk';
}): Promise<DbClientAccount> {
  return apiRequest<DbClientAccount>('/clients/onboard/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
}

export async function importTransactionsDb(clientId: string, file: File): Promise<{
  batchId: string; clientId: string; fileName: string; totalRows: number;
  acceptedRows: number; rejectedRows: number;
  preview: Array<{ row: number; transactionId: string; transactionType: string; transactionDate: string; dueDate: string; amountInr: number; status: string; reason: string }>;
}> {
  const form = new FormData();
  form.append('clientId', clientId);
  form.append('file', file);
  return apiRequest('/transactions/import/', { method: 'POST', body: form });
}

export async function listDbClients(): Promise<DbClientAccount[]> {
  return apiRequest<DbClientAccount[]>('/clients/');
}
