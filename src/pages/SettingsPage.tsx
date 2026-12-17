import React, { useState } from 'react';
import { Brain, Check } from 'lucide-react';
import { HindsightConfiguration } from '../types/neveragain';
import { formatInrExact, parseInrInput } from '../utils/formatters';

interface SettingsPageProps {
  settings: HindsightConfiguration;
  onSaveSettings: (nextSettings: HindsightConfiguration) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onSaveSettings }) => {
  const [memoryBankNamespace, setMemoryBankNamespace] = useState(settings.memoryBankNamespace);
  const [verificationPromotionRule, setVerificationPromotionRule] = useState(
    settings.verificationPromotionRule
  );
  const [separateUnverified, setSeparateUnverified] = useState(
    settings.separateUnverifiedObservations
  );
  const [cfoThresholdText, setCfoThresholdText] = useState(
    formatInrExact(settings.cfoReviewThresholdInr)
  );
  const [delayTriggerText, setDelayTriggerText] = useState(
    `${settings.highRiskDelayTriggerDays} days overdue`
  );
  const [erpConnectors, setErpConnectors] = useState(settings.erpConnectors);
  const [notifyCfo, setNotifyCfo] = useState(settings.notifyCfoOverThreshold);
  const [alertDirector, setAlertDirector] = useState(settings.alertAccountDirectorMissedCommitment);
  const [savedToastVisible, setSavedToastVisible] = useState(false);

  const toggleConnectorStatus = (id: string) => {
    setErpConnectors((prev) =>
      prev.map((conn) =>
        conn.id === id
          ? { ...conn, status: conn.status === 'Active' ? 'Standby' : 'Active' }
          : conn
      )
    );
    setSavedToastVisible(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedThreshold = parseInrInput(cfoThresholdText) || 500000;
    const parsedDelay = Number.parseInt(delayTriggerText.replace(/[^0-9]/g, ''), 10) || 25;

    onSaveSettings({
      ...settings,
      memoryBankNamespace: memoryBankNamespace.trim() || 'meridian-finance-prod-in',
      verificationPromotionRule,
      separateUnverifiedObservations: separateUnverified,
      cfoReviewThresholdInr: parsedThreshold,
      highRiskDelayTriggerDays: parsedDelay,
      erpConnectors,
      notifyCfoOverThreshold: notifyCfo,
      alertAccountDirectorMissedCommitment: alertDirector,
    });
    setSavedToastVisible(true);
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Column: Hindsight Memory & Governance (7 cols) */}
      <div className="xl:col-span-7 flex flex-col gap-5">
        {/* Hindsight Persistent Memory Connection */}
        <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
              <h2 className="font-headline text-headline-sm text-on-surface">
                Hindsight Memory Engine
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-success-green-container text-success-green-text font-label text-label-sm">
              Connected · 42ms latency
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="hs-bank"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Memory bank namespace
              </label>
              <input
                id="hs-bank"
                type="text"
                value={memoryBankNamespace}
                onChange={(e) => {
                  setMemoryBankNamespace(e.target.value);
                  setSavedToastVisible(false);
                }}
                className="w-full rounded-sm border border-outline-variant bg-background px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
              />
            </div>
            <div>
              <label
                htmlFor="hs-policy"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Verification promotion rule
              </label>
              <select
                id="hs-policy"
                value={verificationPromotionRule}
                onChange={(e) => {
                  setVerificationPromotionRule(
                    e.target.value as HindsightConfiguration['verificationPromotionRule']
                  );
                  setSavedToastVisible(false);
                }}
                className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
              >
                <option value="Require UTR / Ledger proof before promoting">
                  Require UTR / Ledger proof before promoting
                </option>
                <option value="Allow CFO manual verification">
                  Allow CFO manual verification
                </option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-sm bg-teal-container border border-teal-border cursor-pointer">
            <div>
              <p className="font-label text-label-md text-teal-text">
                Separate unverified observations from verified outcomes
              </p>
              <p className="text-body-sm text-on-surface-variant">
                Prevents unconfirmed account notes from overriding verified financial history.
              </p>
            </div>
            <input
              type="checkbox"
              checked={separateUnverified}
              onChange={(e) => {
                setSeparateUnverified(e.target.checked);
                setSavedToastVisible(false);
              }}
              aria-label="Separate unverified observations"
              className="w-4 h-4 rounded-sm border-teal-border text-intelligence-teal focus:ring-intelligence-teal"
            />
          </label>
        </section>

        {/* Financial Governance & Risk Thresholds */}
        <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-4">
          <div className="pb-3 border-b border-outline-variant">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Workspace &amp; Financial Governance
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Configure INR exposure thresholds and human-in-the-loop safeguards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="ws-currency"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Reporting currency
              </label>
              <input
                id="ws-currency"
                type="text"
                value={settings.reportingCurrency}
                readOnly
                className="w-full rounded-sm border border-outline-variant bg-background px-3 py-2 text-body-sm text-on-surface"
              />
            </div>
            <div>
              <label
                htmlFor="ws-threshold"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                CFO review threshold
              </label>
              <input
                id="ws-threshold"
                type="text"
                value={cfoThresholdText}
                onChange={(e) => {
                  setCfoThresholdText(e.target.value);
                  setSavedToastVisible(false);
                }}
                className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface tabular-nums focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
              />
            </div>
            <div>
              <label
                htmlFor="ws-delay"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                High-risk delay trigger
              </label>
              <input
                id="ws-delay"
                type="text"
                value={delayTriggerText}
                onChange={(e) => {
                  setDelayTriggerText(e.target.value);
                  setSavedToastVisible(false);
                }}
                className="w-full rounded-sm border border-outline-variant bg-surface px-3 py-2 text-body-sm text-on-surface tabular-nums focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
              />
            </div>
          </div>

          <div className="p-3 rounded-sm bg-background border border-outline-variant flex items-center justify-between gap-3">
            <div>
              <p className="font-label text-label-md text-on-surface">
                Advisory-only governance lock
              </p>
              <p className="text-body-sm text-on-surface-variant">
                Decision Studio records human approvals only and never executes payments or ERP postings.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-sm bg-surface border border-outline-variant font-label text-label-sm text-on-surface shrink-0">
              Enforced
            </span>
          </div>
        </section>
      </div>

      {/* Right Column: Data Connectors & Notifications (5 cols) */}
      <div className="xl:col-span-5 flex flex-col gap-5">
        <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-3.5">
          <h2 className="font-headline text-headline-sm text-on-surface pb-2.5 border-b border-outline-variant">
            ERP &amp; Billing Connectors
          </h2>
          {erpConnectors.map((conn) => (
            <div
              key={conn.id}
              className="flex items-center justify-between gap-3 p-3 rounded-sm bg-background border border-outline-variant"
            >
              <div>
                <p className="font-label text-label-md text-on-surface">{conn.name}</p>
                <p className="text-label-sm text-on-surface-variant">{conn.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleConnectorStatus(conn.id)}
                title="Click to toggle connector state"
                className={`px-2 py-0.5 rounded-sm font-label text-label-sm cursor-pointer transition-colors ${
                  conn.status === 'Active'
                    ? 'bg-success-green-container text-success-green-text'
                    : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {conn.status}
              </button>
            </div>
          ))}
        </section>

        <section className="bg-surface rounded-md border border-outline-variant p-5 shadow-sm flex flex-col gap-3.5">
          <h2 className="font-headline text-headline-sm text-on-surface pb-2.5 border-b border-outline-variant">
            Escalation Routing
          </h2>
          <label className="flex items-center justify-between gap-2 text-body-sm text-on-surface cursor-pointer">
            <span>Notify CFO when client exposure exceeds ₹5L</span>
            <input
              type="checkbox"
              checked={notifyCfo}
              onChange={(e) => {
                setNotifyCfo(e.target.checked);
                setSavedToastVisible(false);
              }}
              className="w-4 h-4 rounded-sm border-outline text-primary focus:ring-intelligence-teal"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-body-sm text-on-surface cursor-pointer">
            <span>Alert Account Director on 2nd missed commitment</span>
            <input
              type="checkbox"
              checked={alertDirector}
              onChange={(e) => {
                setAlertDirector(e.target.checked);
                setSavedToastVisible(false);
              }}
              className="w-4 h-4 rounded-sm border-outline text-primary focus:ring-intelligence-teal"
            />
          </label>

          <button
            type="submit"
            className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-soft font-label text-label-lg transition-colors duration-150 cursor-pointer"
          >
            <Check className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
            <span>Save Configuration</span>
          </button>

          {savedToastVisible && (
            <div className="px-3 py-2 rounded-sm bg-success-green-container border border-success-green text-success-green-text text-body-sm font-medium">
              Workspace &amp; Hindsight configuration saved.
            </div>
          )}
        </section>
      </div>
    </form>
  );
};
