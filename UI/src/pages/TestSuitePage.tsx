import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, Play, RotateCcw, Search } from 'lucide-react';
import { getTestSuiteStatus, nextTestSuiteStep, startTestSuite, TestSuiteStatus } from '../services/neverAgainApi';

export const TestSuitePage: React.FC = () => {
  const [status, setStatus] = useState<TestSuiteStatus>({
    runId: null,
    status: 'Not started',
    totalSteps: 0,
    completedSteps: 0,
    progressPct: 0,
    latestEvent: null,
    events: [],
  });
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    getTestSuiteStatus().then(setStatus).catch(() => undefined);
  }, []);

  const handleStart = async () => {
    setRunning(true);
    setMessage(null);
    try {
      const next = await startTestSuite();
      setStatus(next);
      setMessage('NeverAgain Test Suite initialized. Ready for incremental client and billing-cycle indexing.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not initialize the NeverAgain Test Suite.');
    } finally {
      setRunning(false);
    }
  };

  const handleNext = async () => {
    setRunning(true);
    try {
      const next = await nextTestSuiteStep();
      setStatus(next);
      setMessage(next.status === 'Completed' ? 'All incremental billing cycles are indexed.' : 'One billing cycle indexed and available for recall.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not index the next billing cycle.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunAll = async () => {
    setRunning(true);
    setMessage('Running the NeverAgain incremental indexing sequence...');
    try {
      let next = status;
      if (!status.runId) next = await startTestSuite();
      setStatus(next);
      while (next.completedSteps < next.totalSteps) {
        next = await nextTestSuiteStep();
        setStatus(next);
        await new Promise((resolve) => window.setTimeout(resolve, 35));
      }
      setMessage('NeverAgain Test Suite completed. Hindsight recall is ready for the indexed billing history.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The incremental run stopped unexpectedly.');
    } finally {
      setRunning(false);
    }
  };

  const latest = status.latestEvent;

  return (
    <div className="flex flex-col gap-5">
      <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">NeverAgain Incremental Indexing Suite</h2>
            <p className="font-body text-body-sm text-on-surface-variant">Load one India client and one billing cycle at a time, then inspect Hindsight indexing and recall.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleStart} disabled={running} className="inline-flex items-center gap-2 px-3 py-2 rounded-sm border border-outline-variant text-label-md cursor-pointer disabled:opacity-50">
              <RotateCcw className="w-4 h-4" /> Initialize
            </button>
            <button type="button" onClick={handleNext} disabled={running} className="inline-flex items-center gap-2 px-3 py-2 rounded-sm border border-teal-border bg-teal-container text-teal-text text-label-md cursor-pointer disabled:opacity-50">
              <Database className="w-4 h-4" /> Index next cycle
            </button>
            <button type="button" onClick={handleRunAll} disabled={running} className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-primary text-on-primary text-label-md cursor-pointer disabled:opacity-50">
              <Play className="w-4 h-4 text-intelligence-teal" /> Run full sequence
            </button>
          </div>
        </div>

        {message && <div className="px-3 py-2 rounded-sm bg-teal-container border border-teal-border text-on-surface text-body-sm">{message}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Run status</span><p className="font-title text-title-md text-on-surface mt-1">{status.status}</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Progress</span><p className="font-title text-title-md text-on-surface mt-1 tabular-nums">{status.completedSteps} / {status.totalSteps}</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Completion</span><p className="font-title text-title-md text-teal-text mt-1 tabular-nums">{status.progressPct}%</p></div>
          <div className="p-3 rounded-sm bg-background border border-outline-variant"><span className="font-label text-label-sm text-on-surface-variant">Run ID</span><p className="font-mono text-mono-sm text-on-surface mt-1">{status.runId ?? '—'}</p></div>
        </div>

        <div className="h-2 rounded-sm bg-background border border-outline-variant overflow-hidden"><div className="h-full bg-intelligence-teal transition-all" style={{ width: `${status.progressPct}%` }} /></div>

        {latest && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 rounded-sm border border-teal-border bg-teal-container">
              <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-success-green-text" /><h3 className="font-title text-title-md text-on-surface">Latest indexing status</h3></div>
              <p className="text-body-sm text-on-surface mt-2"><strong>{latest.clientName}</strong> · {latest.clientCode}</p>
              <p className="text-body-sm text-on-surface-variant">Billing cycle {latest.billingCycle} · {latest.status}</p>
              <p className="text-body-sm text-on-surface-variant">Invoices indexed: {latest.invoicesIndexed} · Payments indexed: {latest.paymentsIndexed}</p>
            </div>
            <div className="p-4 rounded-sm border border-outline-variant bg-background">
              <div className="flex items-center gap-2"><Search className="w-4 h-4 text-teal-text" /><h3 className="font-title text-title-md text-on-surface">Hindsight recall</h3></div>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-mono-sm text-on-surface-variant">{JSON.stringify(latest.recall, null, 2)}</pre>
            </div>
          </div>
        )}
      </section>

      <section className="bg-surface rounded-md border border-outline-variant shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-outline-variant"><h3 className="font-title text-title-md text-on-surface">Incremental indexing ledger</h3></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-body-sm"><thead className="bg-background"><tr><th className="p-3">Client</th><th className="p-3">Cycle</th><th className="p-3">Invoice</th><th className="p-3">Payment</th><th className="p-3">Hindsight status</th></tr></thead>
          <tbody>{status.events.slice().reverse().map((event, index) => <tr key={`${event.clientCode}-${event.billingCycle}-${index}`} className="border-t border-outline-variant"><td className="p-3"><strong>{event.clientName}</strong><br/><span className="font-mono text-mono-sm text-on-surface-variant">{event.clientCode}</span></td><td className="p-3 tabular-nums">{event.billingCycle}</td><td className="p-3">{event.invoicesIndexed}</td><td className="p-3">{event.paymentsIndexed}</td><td className="p-3 text-teal-text">{event.status}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>
  );
};
