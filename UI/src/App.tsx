import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ClientIntelligencePage } from './pages/ClientIntelligencePage';
import { DataCenterPage } from './pages/DataCenterPage';
import { DecisionStudioPage } from './pages/DecisionStudioPage';
import { MemoryCenterPage } from './pages/MemoryCenterPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { DataLoadingPage } from './pages/DataLoadingPage';
import {
  computeOverviewMetrics,
  fetchWorkspaceState,
  getDataLoadingStatus,
  loadWorkspaceState,
  persistWorkspaceState,
  resetNeverAgainRemote,
  recordHumanDecisionInState,
  recordHumanDecisionRemote,
  recordOutcomeInState,
  recordOutcomeRemote,
  resetWorkspaceState,
  saveSettingsInState,
  saveWorkspaceState,
} from './services/neverAgainApi';
import {
  DecisionType,
  HindsightConfiguration,
  HumanDecisionChoice,
  NeverAgainStoreState,
  PageRoute,
  UploadedPreviewRow,
} from './types/neveragain';

export default function App() {
  const [state, setState] = useState<NeverAgainStoreState>(() => loadWorkspaceState());
  const [activeRoute, setActiveRoute] = useState<PageRoute>('overview');
  const [hindsightStatus, setHindsightStatus] = useState({
    connected: false,
    verifiedExperiences: 0,
    indexedEvents: 0,
    aiValidatedEvents: 0,
    lastSyncedAt: null as Date | null,
  });
  const [selectedClientId, setSelectedClientId] = useState<string>(() => {
    const initial = loadWorkspaceState();
    return initial.clients[0]?.id ?? '';
  });

  const selectedClient =
    state.clients.find((c) => c.id === selectedClientId) ?? state.clients[0];

  const metrics = computeOverviewMetrics(state);

  useEffect(() => {
    let active = true;

    const refreshHindsightStatus = async () => {
      try {
        const loadingStatus = await getDataLoadingStatus();
        if (!active) return;
        setHindsightStatus({
          connected: loadingStatus.hindsight.status !== 'Local fallback',
          verifiedExperiences: loadingStatus.hindsight.aiValidatedEvents,
          indexedEvents: loadingStatus.hindsight.indexedEvents,
          aiValidatedEvents: loadingStatus.hindsight.aiValidatedEvents,
          lastSyncedAt: new Date(),
        });
      } catch {
        if (active) {
          setHindsightStatus((current) => ({ ...current, connected: false, lastSyncedAt: new Date() }));
        }
      }
    };

    refreshHindsightStatus();
    const interval = window.setInterval(refreshHindsightStatus, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const handleNavigate = (route: PageRoute, clientId?: string) => {
    if (clientId) {
      setSelectedClientId(clientId);
    }
    setActiveRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePeriodChange = (period: NeverAgainStoreState['selectedPeriod']) => {
    const nextState: NeverAgainStoreState = { ...state, selectedPeriod: period };
    setState(nextState);
    saveWorkspaceState(nextState);
  };

  const handleResetDemoData = () => {
    const fresh = resetWorkspaceState();
    setState(fresh);
    setSelectedClientId(fresh.clients[0]?.id ?? '');
    resetNeverAgainRemote().then(async () => {
      const remote = await fetchWorkspaceState();
      if (remote) {
        setState(remote);
        saveWorkspaceState(remote);
      }
      setSelectedClientId(remote?.clients[0]?.id ?? '');
    }).catch(() => undefined);
  };

  const handleStageDataset = (payload: {
    fileName: string;
    totalRows: number;
    acceptedCount: number;
    rejectedCount: number;
    duplicateIdsCount: number;
    invalidDatesCount: number;
    missingValuesCount: number;
    previewRows: UploadedPreviewRow[];
  }) => {
    const nextState: NeverAgainStoreState = {
      ...state,
      stagedFileName: payload.fileName,
      stagedRowCount: payload.totalRows,
      acceptedCount: payload.acceptedCount,
      rejectedCount: payload.rejectedCount,
      duplicateIdsCount: payload.duplicateIdsCount,
      invalidDatesCount: payload.invalidDatesCount,
      missingValuesCount: payload.missingValuesCount,
      uploadedPreviewRows: payload.previewRows,
    };
    setState(nextState);
    saveWorkspaceState(nextState);
  };

  const handleImportAndAnalyze = () => {
    const newImport = {
      id: `imp-${Date.now()}`,
      fileName: state.stagedFileName,
      importDate: '16 Dec 2026, 22:50 IST',
      recordCount: state.acceptedCount,
      statusLabel: 'Completed & Indexed',
      statusTone: 'success' as const,
    };

    const nextState: NeverAgainStoreState = {
      ...state,
      previousImports: [newImport, ...state.previousImports],
      experiencesRecalledCount: state.experiencesRecalledCount + 6,
    };
    setState(nextState);
    saveWorkspaceState(nextState);
  };

  const handleAddInteraction = (clientId: string, title: string, summary: string) => {
    const nextClients = state.clients.map((c) => {
      if (c.id !== clientId) return c;
      return {
        ...c,
        interactions: [
          {
            id: `int-${Date.now()}`,
            title,
            summary,
            date: '16 Dec 2026',
          },
          ...c.interactions,
        ],
      };
    });
    const nextState: NeverAgainStoreState = { ...state, clients: nextClients };
    setState(nextState);
    saveWorkspaceState(nextState);
  };

  const handleRecordHumanDecision = (params: {
    clientId: string;
    decisionType: DecisionType;
    proposedAmountInr: number;
    choice: HumanDecisionChoice;
  }) => {
    const { nextState, decisionId } = recordHumanDecisionInState(state, params);
    setState(nextState);
    recordHumanDecisionRemote(params).then((remote) => {
      setState(remote.state);
      saveWorkspaceState(remote.state);
    }).catch(() => undefined);
    return decisionId;
  };

  const handleRecordOutcome = (params: {
    relatedDecisionLabel: string;
    actualOutcome: string;
    amountRecoveredInr: number;
    financialImpact: string;
    verificationStatus: string;
    outcomeDescription: string;
    supportingEvidence: string;
  }) => {
    const { nextState, memoryId } = recordOutcomeInState(state, params);
    setState(nextState);
    recordOutcomeRemote(params).then((remote) => {
      setState(remote.state);
      saveWorkspaceState(remote.state);
    }).catch(() => undefined);
    return memoryId;
  };

  const handleSaveSettings = (newSettings: HindsightConfiguration) => {
    const nextState = saveSettingsInState(state, newSettings);
    setState(nextState);
  };

  const routeMeta: Record<PageRoute, { breadcrumb: string; title: string }> = {
    overview: {
      breadcrumb: 'Overview',
      title: 'Overview — Revenue Intelligence',
    },
    'data-center': {
      breadcrumb: 'Data Center',
      title: 'Data Center — Ingestion & Validation',
    },
    'client-intelligence': {
      breadcrumb: 'Client Intelligence',
      title: `Client Intelligence — ${selectedClient.name}`,
    },
    'decision-studio': {
      breadcrumb: 'Decision Studio',
      title: 'Decision Studio — Financial Exposure & Memory Assessment',
    },
    'memory-center': {
      breadcrumb: 'Memory Center',
      title: 'Memory Center — Organizational Learning & Outcomes',
    },
    'test-suite': {
      breadcrumb: 'Data Loading',
      title: 'NeverAgain — Incremental Data Loading and Hindsight Sync',
    },
    settings: {
      breadcrumb: 'Settings',
      title: 'Settings & Hindsight Configuration',
    },
  };

  const currentMeta = routeMeta[activeRoute];

  useEffect(() => {
    let active = true;
    fetchWorkspaceState().then((remote) => {
      if (!active) return;
      if (remote) {
        setState(remote);
        saveWorkspaceState(remote);
      } else {
        persistWorkspaceState(state).catch(() => undefined);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    persistWorkspaceState(state).catch(() => undefined);
  }, [state]);

  return (
    <AppShell
      activeRoute={activeRoute}
      breadcrumbLabel={currentMeta.breadcrumb}
      pageTitle={currentMeta.title}
      state={state}
      verifiedExperiencesCount={hindsightStatus.verifiedExperiences}
      hindsightConnected={hindsightStatus.connected}
      hindsightLastSyncedAt={hindsightStatus.lastSyncedAt}
      onNavigate={handleNavigate}
      onPeriodChange={handlePeriodChange}
      onResetDemoData={handleResetDemoData}
    >
      {activeRoute === 'overview' && (
        <OverviewPage state={state} onNavigate={handleNavigate} />
      )}
      {activeRoute === 'data-center' && (
        <DataCenterPage
          state={state}
          onStageDataset={handleStageDataset}
          onImportAndAnalyze={handleImportAndAnalyze}
          onNavigate={handleNavigate}
        />
      )}
      {activeRoute === 'client-intelligence' && (
        <ClientIntelligencePage
          state={state}
          selectedClientId={selectedClientId}
          onSelectClient={setSelectedClientId}
          onNavigate={handleNavigate}
          onAddInteraction={handleAddInteraction}
        />
      )}
      {activeRoute === 'decision-studio' && (
        <DecisionStudioPage
          state={state}
          initialClientId={selectedClientId}
          onRecordHumanDecision={handleRecordHumanDecision}
          onNavigate={handleNavigate}
        />
      )}
      {activeRoute === 'memory-center' && (
        <MemoryCenterPage state={state} onRecordOutcome={handleRecordOutcome} />
      )}
      {activeRoute === 'test-suite' && <DataLoadingPage />}
      {activeRoute === 'settings' && (
        <SettingsPage settings={state.settings} onSaveSettings={handleSaveSettings} />
      )}
    </AppShell>
  );
}
