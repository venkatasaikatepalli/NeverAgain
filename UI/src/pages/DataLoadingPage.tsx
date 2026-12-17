import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, RefreshCw, Search, Sparkles } from 'lucide-react';
import { DataLoadingStatus, getDataLoadingStatus, loadAllBillingCycles, loadBillingCycle } from '../services/neverAgainApi';

export const DataLoadingPage: React.FC = () => {
  const [status, setStatus] = useState<DataLoadingStatus | null>(null);
  const [clientId, setClientId] = useState('');
  const [billingCycle, setBillingCycle] = useState('2025-01');
  const [loading, setLoading] = useState(false);
  const [loadingFull, setLoadingFull] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = async () => {
    const next = await getDataLoadingStatus();
    setStatus(next);
    if (!clientId && next.clients.length) setClientId(next.clients[0].clientId);
  };

  useEffect(() => { refresh().catch(() => undefined); }, []);

  const handleLoadCycle = async () => {
    if (!clientId) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await loadBillingCycle(clientId, billingCycle);
      setStatus(response.status);
      setMessage(`${response.clientName} - ${billingCycle} loaded. ${response.hindsightStatus}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load this billing cycle.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadFull = async () => {
    if (!clientId) return;
    setLoadingFull(true);
    setMessage(null);
    try {
      const response = await loadAllBillingCycles(clientId);
      setStatus(response.status);
      setMessage(`${response.clientName}: 24 billing cycles loaded. ${response.loadedCycles} now available in NeverAgain.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load all billing cycles.');
    } finally {
      setLoadingFull(false);
    }
  };

  const selectedClient = status?.clients.find((client) => client.clientId === clientId);
  const latest = status?.hindsight.latest[0];
  const selectedCycleLoaded = selectedClient?.cycles.find((cycle) => cycle.billingCycle === billingCycle)?.loaded ?? false;
  const allSelectedClientCyclesLoaded = (selectedClient?.loadedCycles ?? 0) >= 24;
  const cycles = Array.from({ length: 24 }, (_, index) => {
    const year = 2025 + Math.floor(index / 12);
    const month = (index % 12) + 1;
    return `${year}-${String(month).padStart(2, '0')}`;
  });

  return (
    <div className="flex flex-col gap-5">
      <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">NeverAgain Data Loading</h2>
            <p className="font-body text-body-sm text-on-surface-variant">Load one India client and one billing cycle at a time, then inspect database and Hindsight synchronization.</p>
          </div>
          <button type="button" onClick={() => refresh().catch(() => undefined)} className="inline-flex items-center gap-2 px-3 py-2 rounded-sm border border-outline-variant text-label-md cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Refresh status
          </button>
        </div>

        <div className="px-4 py-3 rounded-md bg-teal-container border border-teal-border ring-1 ring-teal-border/40">
          <h3 className="font-title text-title-md text-on-surface">What this feature does</h3>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">Load real NeverAgain billing activity incrementally by India client and billing cycle. Each action writes invoice/payment transactions to SQLite, then synchronizes an observation, interaction, decision, outcome, learning, and Hindsight recall event.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Data status</span><p className="font-title text-title-md text-success-green-text mt-1">{status?.status ?? 'Loading'}</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">India clients</span><p className="font-title text-title-md text-on-surface mt-1">{status?.clientCount ?? 0}</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Loaded cycles</span><p className="font-title text-title-md text-teal-text mt-1">{status?.totalLoadedCycles ?? 0}</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Selected client transactions</span><p className="font-title text-title-md text-on-surface mt-1">{selectedClient?.transactionCount ?? 0}</p></div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 flex flex-col gap-1">
            <span className="font-label text-label-md">India client</span>
            <select value={clientId} onChange={(event) => setClientId(event.target.value)} className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm">
              {status?.clients.map((client) => <option key={client.clientId} value={client.clientId}>{client.clientName} ({client.clientCode})</option>)}
            </select>
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-label-md">Billing cycle</span>
            <select value={billingCycle} onChange={(event) => setBillingCycle(event.target.value)} className="rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm">
              {cycles.map((cycle) => <option key={cycle} value={cycle}>{cycle}{selectedClient?.cycles.find((item) => item.billingCycle === cycle)?.loaded ? ' — Loaded' : ''}</option>)}
            </select>
          </label>
          <button type="button" onClick={handleLoadCycle} disabled={!clientId || loading || selectedCycleLoaded} className="md:col-span-2 min-h-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary text-label-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            <Database className="w-4 h-4 text-intelligence-teal" /> {selectedCycleLoaded ? 'Cycle already loaded' : 'Load selected cycle'}
          </button>
          <button type="button" onClick={handleLoadFull} disabled={!clientId || loadingFull || allSelectedClientCyclesLoaded} className="md:col-span-3 min-h-10 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm border border-teal-border bg-teal-container text-teal-text text-label-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            <Database className="w-4 h-4" /> {allSelectedClientCyclesLoaded ? 'Full 24-cycle load complete' : 'Load full 24 cycles'}
          </button>
        </div>

        {message && <div className="px-3 py-2 rounded-sm bg-teal-container border border-teal-border text-on-surface text-body-sm">{message}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 rounded-sm border border-teal-border bg-teal-container">
            <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-success-green-text" /><h3 className="font-title text-title-md text-on-surface">Database load status</h3></div>
            <p className="text-body-sm text-on-surface mt-2"><strong>{selectedClient?.clientName ?? 'Select a client'}</strong></p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-body-sm text-on-surface-variant">
              <span>Transactions: <strong className="text-on-surface">{selectedClient?.transactionCount ?? 0}</strong></span>
              <span>Loaded cycles: <strong className="text-on-surface">{selectedClient?.loadedCycles ?? 0}</strong></span>
              <span>Observations: <strong className="text-on-surface">{selectedClient?.observationCount ?? 0}</strong></span>
              <span>Interactions: <strong className="text-on-surface">{selectedClient?.interactionCount ?? 0}</strong></span>
              <span>Decisions: <strong className="text-on-surface">{selectedClient?.decisionCount ?? 0}</strong></span>
              <span>Outcomes: <strong className="text-on-surface">{selectedClient?.outcomeCount ?? 0}</strong></span>
              <span>Learnings: <strong className="text-on-surface">{selectedClient?.learningCount ?? 0}</strong></span>
              <span>Hindsight events: <strong className="text-on-surface">{selectedClient?.hindsightEventCount ?? 0}</strong></span>
            </div>
          </div>
          <div className="p-4 rounded-sm border border-outline-variant bg-background ring-1 ring-teal-border/30">
            <div className="flex items-center gap-2"><Search className="w-4 h-4 text-teal-text" /><h3 className="font-title text-title-md text-on-surface">Hindsight synchronization</h3></div>
            <p className="text-body-sm text-on-surface mt-2">{status?.hindsight.status ?? 'Checking'} · {status?.hindsight.namespace}</p>
            <p className="text-body-sm text-on-surface-variant">Indexed events: {status?.hindsight.indexedEvents ?? 0} · Synced: {status?.hindsight.syncedEvents ?? 0} · Local fallback: {status?.hindsight.localFallbackEvents ?? 0}</p>
            <p className="text-body-sm text-success-green-text mt-1 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              AI-verified memories: {status?.hindsight.aiValidatedEvents ?? 0}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-body-sm text-on-surface-variant">
              <span>Observations: {status?.hindsight.observationCount ?? 0}</span>
              <span>Interactions: {status?.hindsight.interactionCount ?? 0}</span>
              <span>Decisions: {status?.hindsight.decisionCount ?? 0}</span>
              <span>Outcomes: {status?.hindsight.outcomeCount ?? 0}</span>
              <span>Learnings: {status?.hindsight.learningCount ?? 0}</span>
              <span>Recall ready: {latest ? 'Yes' : 'Pending'}</span>
            </div>
            {latest && (
              <div className="mt-2 text-body-sm text-on-surface-variant">
                <p>Latest: {latest.clientName} · {latest.billingCycle} · {latest.status}</p>
                <p className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-success-green-text" aria-hidden="true" />
                  <span>AI validation: {latest.aiValidation?.verified ? 'Verified' : 'Needs evidence'} · {typeof latest.aiValidation?.provider === 'string' ? latest.aiValidation.provider : 'Pending'} · Confidence {typeof latest.aiValidation?.confidence === 'number' ? `${Math.round(latest.aiValidation.confidence * 100)}%` : 'Pending'}</span>
                </p>
                {typeof latest.aiValidation?.reason === 'string' && (
                  <p className="mt-1 px-2.5 py-2 rounded-sm bg-surface border border-warning-amber/50 text-warning-amber-text">
                    {latest.aiValidation.reason}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {selectedClient && (
        <section className="bg-surface rounded-md border border-outline-variant shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-outline-variant"><h3 className="font-title text-title-md text-on-surface">Client billing-cycle load status</h3></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 p-3">
            {selectedClient.cycles.map((cycle) => (
              <button key={cycle.billingCycle} type="button" onClick={() => setBillingCycle(cycle.billingCycle)} className={`p-2 rounded-sm border text-center ${cycle.loaded ? 'bg-success-green-container border-success-green text-success-green-text' : 'bg-background border-outline-variant text-on-surface-variant'}`}>
                <span className="font-mono text-mono-sm">{cycle.billingCycle}</span><br />
                <span className="text-label-sm">{cycle.loaded ? 'Loaded' : 'Not loaded'} · {cycle.invoiceCount + cycle.paymentCount}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
