export type PageRoute =
  | 'overview'
  | 'data-center'
  | 'client-intelligence'
  | 'decision-studio'
  | 'memory-center'
  | 'test-suite'
  | 'settings';

export type RiskLevel = 'High Risk' | 'Medium Risk' | 'Low Risk';

export type DecisionType =
  | 'Approve additional expenditure'
  | 'Extend client credit'
  | 'Continue service delivery'
  | 'Prioritize invoice collection'
  | 'Resolve billing dispute'
  | 'Review client financial exposure';

export type HumanDecisionChoice =
  | 'Approve'
  | 'Approve with Conditions'
  | 'Request More Information'
  | 'Hold for Review';

export type MemoryFilterCategory =
  | 'all'
  | 'successful'
  | 'failed'
  | 'client'
  | 'org'
  | 'corrected';

export interface MonthlyBillingPoint {
  month: string;
  invoicedLakhs: number;
  collectedLakhs: number;
  avgDelayDays: number;
  outstandingLakhs: number;
}

export interface ClientDnaObservation {
  id: string;
  label: string;
  text: string;
  refCode: string;
  date: string;
  tone: 'neutral' | 'success' | 'danger' | 'warning';
}

export interface InvoiceRecord {
  invoiceId: string;
  issueDate: string;
  dueDate: string;
  amountInr: number;
  statusLabel: string;
  statusTone: 'danger' | 'warning' | 'success' | 'neutral';
}

export interface LedgerTransaction {
  reference: string;
  date: string;
  type: string;
  amountInr: number;
  isPayment?: boolean;
  settlementLabel: string;
  settlementTone: 'danger' | 'success' | 'neutral';
}

export interface ClientInteraction {
  id: string;
  title: string;
  summary: string;
  date: string;
}

export interface HistoricalDecisionRecord {
  decisionId: string;
  actionTaken: string;
  verifiedOutcome: string;
  outcomeTone: 'success' | 'danger' | 'warning' | 'neutral';
  date: string;
}

export interface ClientRecord {
  id: string;
  code: string;
  initials: string;
  name: string;
  riskLevel: RiskLevel;
  monthlyBillingInr: number;
  totalInvoicedInr: number;
  totalCollectedInr: number;
  outstandingInr: number;
  overdueInr: number;
  avgDelayDays: number;
  paymentTrend: string;
  paymentTrendTone: 'danger' | 'warning' | 'success' | 'neutral';
  recommendedAction: string;
  lastPaymentDate: string;
  currentBillingCycle: string;
  series6m: MonthlyBillingPoint[];
  dnaObservations: ClientDnaObservation[];
  aiNextAction: {
    summary: string;
    groundedRefs: string[];
  };
  invoices: InvoiceRecord[];
  ledger: LedgerTransaction[];
  interactions: ClientInteraction[];
  historicalDecisions: HistoricalDecisionRecord[];
}

export interface MemoryExperience {
  id: string;
  clientId: string;
  clientName: string;
  date: string;
  categories: Exclude<MemoryFilterCategory, 'all'>[];
  badgeLabel: string;
  badgeTone: 'success' | 'danger' | 'warning';
  situation: string;
  decision: string;
  outcome?: string;
  lessonLearned?: string;
  observationNote?: string;
  statusNote?: string;
  isVerified: boolean;
}

export interface LearningActivityItem {
  id: string;
  dotTone: 'success' | 'teal' | 'warning';
  titlePrefix: string;
  clientName: string;
  titleSuffix?: string;
  refCode: string;
  date: string;
}

export interface ArAgingBucket {
  label: string;
  amountLakhs: number;
  percentage: number;
  barTone: 'teal' | 'primary' | 'warning' | 'danger';
  textTone: 'neutral' | 'warning' | 'danger';
}

export interface DecisionEvaluationRequest {
  clientId: string;
  decisionType: DecisionType;
  proposedAmountInr: number;
  description: string;
  justification: string;
  additionalContext: string;
}

export interface DecisionModeAssessment {
  riskLevel: string;
  riskTone: 'danger' | 'warning' | 'success';
  riskSubtext: string;
  recommendedDecision: string;
  recommendedSubtext: string;
  summaryBannerTitle: string;
  summaryBannerText: string;
  currentDataObservations: string[];
  relevantHistoricalExperiences: { ref: string; text: string }[];
  successfulInterventions: { text: string; ref: string };
  failedInterventions: { text: string; ref: string };
  alternativeActions: string;
  missingInformation: string;
  evidenceReferences: { code: string; isMemory: boolean }[];
}

export interface DecisionEvaluationResponse {
  clientId: string;
  clientName: string;
  openOutstandingInr: number;
  proposedAmountInr: number;
  totalExposureInr: number;
  dataOnly: DecisionModeAssessment;
  hindsightMemory: DecisionModeAssessment;
}

export interface PendingDecisionItem {
  id: string;
  label: string;
  clientId: string;
  clientName: string;
  decisionType: DecisionType;
  choice: HumanDecisionChoice;
  proposedAmountInr: number;
  date: string;
}

export interface UploadedPreviewRow {
  invoiceId: string;
  clientName: string;
  dueDate: string;
  amountInr: number;
  validationStatus: string;
  statusTone: 'success' | 'danger' | 'warning';
  hasInvalidDate?: boolean;
  isMissingClient?: boolean;
}

export interface PreviousImportRecord {
  id: string;
  fileName: string;
  importDate: string;
  recordCount: number;
  statusLabel: string;
  statusTone: 'success' | 'teal';
}

export interface ErpConnectorItem {
  id: string;
  name: string;
  subtitle: string;
  status: 'Active' | 'Standby';
}

export interface HindsightConfiguration {
  memoryBankNamespace: string;
  verificationPromotionRule:
    | 'Require UTR / Ledger proof before promoting'
    | 'Allow CFO manual verification';
  separateUnverifiedObservations: boolean;
  reportingCurrency: string;
  cfoReviewThresholdInr: number;
  highRiskDelayTriggerDays: number;
  advisoryGovernanceLocked: boolean;
  erpConnectors: ErpConnectorItem[];
  notifyCfoOverThreshold: boolean;
  alertAccountDirectorMissedCommitment: boolean;
}

export interface NeverAgainStoreState {
  selectedPeriod: 'Q3 FY26 (Oct–Dec)' | 'Q2 FY26 (Jul–Sep)' | 'H2 FY26 (Jul–Dec)';
  clients: ClientRecord[];
  memories: MemoryExperience[];
  learningActivity: LearningActivityItem[];
  pendingDecisions: PendingDecisionItem[];
  stagedFileName: string;
  stagedRowCount: number;
  acceptedCount: number;
  rejectedCount: number;
  duplicateIdsCount: number;
  invalidDatesCount: number;
  missingValuesCount: number;
  uploadedPreviewRows: UploadedPreviewRow[];
  previousImports: PreviousImportRecord[];
  settings: HindsightConfiguration;
  experiencesRecalledCount: number;
  lessonsLearnedCount: number;
}
