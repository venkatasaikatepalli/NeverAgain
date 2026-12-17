import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Building2,
  Calendar,
  ChevronRight,
  Database,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ClientRecord, NeverAgainStoreState, PageRoute } from '../types/neveragain';
import { formatInrExact } from '../utils/formatters';

interface AppShellProps {
  activeRoute: PageRoute;
  breadcrumbLabel: string;
  pageTitle: string;
  state: NeverAgainStoreState;
  verifiedExperiencesCount: number;
  hindsightConnected: boolean;
  hindsightLastSyncedAt: Date | null;
  onNavigate: (route: PageRoute, clientId?: string) => void;
  onPeriodChange: (period: NeverAgainStoreState['selectedPeriod']) => void;
  onResetDemoData: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { route: PageRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { route: 'overview', label: 'Overview', icon: LayoutDashboard },
  { route: 'data-center', label: 'Data Center', icon: Database },
  { route: 'client-intelligence', label: 'Client Intelligence', icon: Building2 },
  { route: 'decision-studio', label: 'Decision Studio', icon: Scale },
  { route: 'memory-center', label: 'Memory Center', icon: Brain },
  { route: 'test-suite', label: 'Data Loading*', icon: Database },
];

const PERIOD_OPTIONS: NeverAgainStoreState['selectedPeriod'][] = [
  'Q3 FY26 (Oct–Dec)',
  'Q2 FY26 (Jul–Sep)',
  'H2 FY26 (Jul–Dec)',
];

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  breadcrumbLabel,
  pageTitle,
  state,
  verifiedExperiencesCount,
  hindsightConnected,
  hindsightLastSyncedAt,
  onNavigate,
  onPeriodChange,
  onResetDemoData,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { clients: [] as ClientRecord[], invoices: [] as { invoiceId: string; clientId: string; clientName: string; amountInr: number; statusLabel: string }[] };

    const clients = state.clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.riskLevel.toLowerCase().includes(q)
    );

    const invoices = state.clients.flatMap((c) =>
      c.invoices
        .filter((inv) => inv.invoiceId.toLowerCase().includes(q) || inv.statusLabel.toLowerCase().includes(q))
        .map((inv) => ({
          invoiceId: inv.invoiceId,
          clientId: c.id,
          clientName: c.name,
          amountInr: inv.amountInr,
          statusLabel: inv.statusLabel,
        }))
    );

    return { clients: clients.slice(0, 5), invoices: invoices.slice(0, 5) };
  }, [searchQuery, state.clients]);

  const handleNavClick = (route: PageRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <div className="h-screen overflow-hidden flex bg-background text-on-surface">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-primary/40 z-20 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Left Navigation Sidebar */}
      <aside
        id="app-sidebar"
        className={`w-60 shrink-0 h-screen bg-surface border-r border-outline-variant flex flex-col justify-between overflow-y-auto transition-transform duration-150 ${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-30 flex h-screen overflow-y-auto shadow-lg' : 'hidden lg:flex'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="h-14 px-4 flex items-center justify-between gap-2.5 border-b border-outline-variant">
            <button
              type="button"
              onClick={() => handleNavClick('overview')}
              className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-sm bg-primary text-on-primary flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-intelligence-teal" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-title text-title-md text-on-surface leading-tight whitespace-nowrap">
                  NeverAgain
                </div>
                <div className="font-label text-label-sm text-on-surface-variant truncate">
                  Decision Intelligence
                </div>
              </div>
            </button>
            {mobileMenuOpen && (
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden inline-flex items-center justify-center w-7 h-7 rounded-sm text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="p-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNavClick(item.route)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-sm font-label text-label-lg transition-colors duration-150 cursor-pointer text-left ${
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-background'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-intelligence-teal' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-outline-variant flex flex-col gap-3">
          <button
            type="button"
            onClick={() => handleNavClick('memory-center')}
            className="text-left px-3 py-2.5 rounded-sm bg-teal-container border border-teal-border ring-1 ring-teal-border/40 hover:border-intelligence-teal transition-colors duration-150 cursor-pointer"
          >
            <div className="flex items-center gap-2 mb-0.5">
              <span
                role="status"
                aria-label={hindsightConnected ? 'Hindsight Connected' : 'Hindsight Local Fallback'}
                className={`inline-block w-2 h-2 rounded-full shrink-0 ${hindsightConnected ? 'bg-success-green' : 'bg-warning-amber'}`}
              />
              <Sparkles className="w-3.5 h-3.5 text-intelligence-teal" aria-hidden="true" />
              <span className="font-label text-label-md text-teal-text">
                {hindsightConnected ? 'Hindsight Connected' : 'Hindsight Fallback'}
              </span>
            </div>
            <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {verifiedExperiencesCount} AI-verified memories
            </p>
            <p className="font-label text-label-sm text-on-surface-variant mt-0.5">
              Synced {hindsightLastSyncedAt ? hindsightLastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Pending'} · 30 sec
            </p>
          </button>

          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <div className="min-w-0">
              <p className="font-label text-label-md text-on-surface truncate">
                Meridian Tech Services
              </p>
              <p className="font-label text-label-sm text-on-surface-variant truncate">
                Enterprise Workspace
              </p>
            </div>
            <button
              type="button"
              aria-label="Workspace settings"
              aria-current={activeRoute === 'settings' ? 'page' : undefined}
              onClick={() => handleNavClick('settings')}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-sm transition-colors duration-150 shrink-0 cursor-pointer ${
                activeRoute === 'settings'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-background'
              }`}
            >
              <Settings
                className={`w-4 h-4 ${activeRoute === 'settings' ? 'text-intelligence-teal' : ''}`}
              />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 h-screen flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-14 bg-surface border-b border-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="mobile-menu-btn"
              type="button"
              aria-label="Toggle navigation"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-sm border border-outline-variant text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-label-sm text-on-surface-variant">
                <span>NeverAgain</span>
                <ChevronRight className="w-3 h-3" aria-hidden="true" />
                <span className="text-on-surface">{breadcrumbLabel}</span>
              </nav>
              <h1 className="font-headline text-headline-sm text-on-surface truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global Search */}
            <div ref={searchRef} className="relative hidden md:block">
              <Search
                className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search clients, invoices..."
                aria-label="Global search"
                className="w-56 pl-8 pr-3 py-1.5 rounded-sm border border-outline-variant bg-background text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-intelligence-teal focus:ring-1 focus:ring-intelligence-teal"
              />
              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 bg-surface rounded-md border border-outline-variant shadow-lg z-30 overflow-hidden">
                  {searchResults.clients.length === 0 && searchResults.invoices.length === 0 ? (
                    <div className="p-3 text-body-sm text-on-surface-variant">
                      No clients or invoices match &ldquo;{searchQuery}&rdquo;.
                    </div>
                  ) : (
                    <div className="divide-y divide-outline-variant">
                      {searchResults.clients.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-label-sm text-on-surface-variant">
                            Clients
                          </div>
                          {searchResults.clients.map((client) => (
                            <button
                              key={client.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                onNavigate('client-intelligence', client.id);
                              }}
                              className="w-full px-2 py-1.5 rounded-sm hover:bg-background flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div>
                                <div className="text-body-sm font-medium text-on-surface">
                                  {client.name}
                                </div>
                                <div className="text-label-sm font-mono text-on-surface-variant">
                                  {client.code}
                                </div>
                              </div>
                              <span
                                className={`text-label-sm font-label px-2 py-0.5 rounded-sm ${
                                  client.riskLevel === 'High Risk'
                                    ? 'bg-risk-red-container text-risk-red-text'
                                    : client.riskLevel === 'Medium Risk'
                                      ? 'bg-warning-amber-container text-warning-amber-text'
                                      : 'bg-success-green-container text-success-green-text'
                                }`}
                              >
                                {client.riskLevel}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.invoices.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-label-sm text-on-surface-variant">
                            Invoices
                          </div>
                          {searchResults.invoices.map((inv) => (
                            <button
                              key={`${inv.clientId}-${inv.invoiceId}`}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchQuery('');
                                onNavigate('client-intelligence', inv.clientId);
                              }}
                              className="w-full px-2 py-1.5 rounded-sm hover:bg-background flex items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <div>
                                <div className="text-mono-sm font-mono text-on-surface">
                                  {inv.invoiceId}
                                </div>
                                <div className="text-label-sm text-on-surface-variant">
                                  {inv.clientName}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-body-sm text-on-surface tabular-nums">
                                  {formatInrExact(inv.amountInr)}
                                </div>
                                <div className="text-label-sm text-on-surface-variant">
                                  {inv.statusLabel}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Period Selector */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-outline-variant bg-surface text-label-md text-on-surface">
              <Calendar className="w-3.5 h-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
              <select
                aria-label="Reporting period"
                value={state.selectedPeriod}
                onChange={(e) =>
                  onPeriodChange(e.target.value as NeverAgainStoreState['selectedPeriod'])
                }
                className="bg-transparent border-0 p-0 pr-5 text-label-md text-on-surface tabular-nums focus:ring-0 cursor-pointer"
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Upload Data CTA */}
            {/* <button
              type="button"
              onClick={() => onNavigate('data-center')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-on-primary hover:bg-primary-soft transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-label text-label-md">Upload Data</span>
            </button> */}

            {/* User Profile Badge */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="w-8 h-8 rounded-full bg-surface-subtle border border-outline-variant flex items-center justify-center text-label-md font-semibold text-on-surface hover:border-intelligence-teal transition-colors cursor-pointer"
                title="Venkata Sai Katepalli — CFO"
                aria-label="Workspace profile menu"
              >
                <span>VS</span>
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 bg-surface rounded-md border border-outline-variant shadow-lg p-3 z-30 flex flex-col gap-2.5">
                  <div>
                    <p className="font-title text-title-md text-on-surface">Venkata Sai Katepalli</p>
                    <p className="text-body-sm text-on-surface-variant">
                      Chief Financial Officer · Meridian Tech
                    </p>
                  </div>
                  <div className="border-t border-outline-variant pt-2 flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('settings');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-sm text-left text-body-sm text-on-surface hover:bg-background flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-on-surface-variant" />
                      <span>Hindsight Configuration</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onResetDemoData();
                      }}
                      className="w-full px-2.5 py-1.5 rounded-sm text-left text-body-sm text-risk-red-text hover:bg-risk-red-container flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset NeverAgain Data</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Main */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
          {children}
        </main>
      </div>
    </div>
  );
};
