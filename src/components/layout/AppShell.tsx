import React, { useMemo, useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Tag,
  HeartHandshake,
  Stethoscope,
  Wheat,
  ArrowLeftRight,
  Wallet,
  BarChart3,
  Bot,
  MessageSquare,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { canAccessModule, ROLES, ROLE_MAP } from '@/lib/permissions';
import type { ModuleKey, RoleId } from '@/types/domain';
import { BrandLogo, Badge, Modal, ToastContainer } from '@/components/ui/Primitives';
import { cn, daysUntil } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  module: ModuleKey;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Core Operations' | 'Insights & Tools' | 'System';
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard, group: 'Core Operations' },
  { to: '/animals', label: 'Animal & Herd Registry', module: 'animals', icon: Tag, group: 'Core Operations' },
  { to: '/breeding', label: 'Breeding & Births', module: 'breeding', icon: HeartHandshake, group: 'Core Operations' },
  { to: '/care', label: 'Care & Vaccination', module: 'care', icon: Stethoscope, group: 'Core Operations' },
  { to: '/feed', label: 'Feed & Supplies', module: 'feed', icon: Wheat, group: 'Core Operations' },
  { to: '/sales', label: 'Transfers & Sales', module: 'sales', icon: ArrowLeftRight, group: 'Core Operations' },
  { to: '/costs', label: 'Costs & Ledger', module: 'costs', icon: Wallet, group: 'Core Operations' },
  { to: '/reports', label: 'Report Centre', module: 'reports', icon: BarChart3, group: 'Insights & Tools' },
  { to: '/assistant', label: 'Local Assistant', module: 'assistant', icon: Bot, group: 'Insights & Tools' },
  { to: '/communications', label: 'Communications', module: 'communications', icon: MessageSquare, group: 'Insights & Tools' },
  { to: '/settings', label: 'Settings & Backup', module: 'settings', icon: Settings, group: 'System' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    settings,
    branches,
    animals,
    careRecords,
    feedItems,
    salesTransfers,
    breedingRecords,
    activeRole,
    activeBranchId,
    setActiveRole,
    setActiveBranchId,
    toggleTheme,
    toggleSidebar,
    toasts,
    dismissToast,
  } = useAppStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [query, setQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  // Apply light/dark class on html element
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Keyboard shortcut Ctrl/Cmd + K for global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;

  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; meta: string; to: string; tone: 'danger' | 'warning' }> = [];
    careRecords
      .filter((c) => inBranch(c.branchId) && !c.archivedAt && c.reviewStatus !== 'Completed')
      .forEach((c) => {
        const d = daysUntil(c.followUpDate);
        if (d !== null && d < 0) {
          const anm = animals.find((a) => a.id === c.animalId);
          list.push({
            id: c.id,
            title: `Overdue care: ${c.careLabel}`,
            meta: `${anm?.tagId ?? c.animalId} · Due ${c.followUpDate}`,
            to: '/care',
            tone: 'danger',
          });
        }
      });
    feedItems
      .filter((f) => inBranch(f.branchId) && f.status !== 'Archived')
      .forEach((f) => {
        if (f.status === 'Expired') {
          list.push({
            id: f.id,
            title: `Expired stock: ${f.name}`,
            meta: `${f.sku} · Lot ${f.receivedLot}`,
            to: '/feed',
            tone: 'danger',
          });
        } else if (f.status === 'Low Stock' || f.status === 'Out of Stock') {
          list.push({
            id: f.id,
            title: `Low stock: ${f.name}`,
            meta: `${f.currentStock} ${f.unit} (Reorder: ${f.reorderLevel})`,
            to: '/feed',
            tone: 'warning',
          });
        }
      });
    salesTransfers
      .filter((s) => inBranch(s.branchId) && s.status === 'Pending Approval')
      .forEach((s) => {
        list.push({
          id: s.id,
          title: `Pending approval: ${s.refCode}`,
          meta: `${s.movementType} · ${s.buyerAlias}`,
          to: '/sales',
          tone: 'warning',
        });
      });
    return list;
  }, [careRecords, feedItems, salesTransfers, animals, activeBranchId]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; sub: string; badge: string; to: string }> = [];
    animals.forEach((a) => {
      if (
        a.tagId.toLowerCase().includes(q) ||
        a.refCode.toLowerCase().includes(q) ||
        (a.nameAlias ?? '').toLowerCase().includes(q) ||
        a.breedLabel.toLowerCase().includes(q)
      ) {
        results.push({ label: `${a.tagId}${a.nameAlias ? ` · ${a.nameAlias}` : ''}`, sub: `${a.breedLabel} (${a.status})`, badge: 'Animal', to: '/animals' });
      }
    });
    breedingRecords.forEach((b) => {
      if (b.refCode.toLowerCase().includes(q) || b.outcome.toLowerCase().includes(q)) {
        results.push({ label: b.refCode, sub: `${b.outcome} · ${b.eventDate}`, badge: 'Breeding', to: '/breeding' });
      }
    });
    careRecords.forEach((c) => {
      if (c.refCode.toLowerCase().includes(q) || c.careLabel.toLowerCase().includes(q)) {
        results.push({ label: `${c.refCode} · ${c.careLabel}`, sub: `${c.eventDate} · ${c.reviewStatus}`, badge: 'Care', to: '/care' });
      }
    });
    feedItems.forEach((f) => {
      if (f.sku.toLowerCase().includes(q) || f.name.toLowerCase().includes(q)) {
        results.push({ label: `${f.sku} · ${f.name}`, sub: `${f.currentStock} ${f.unit}`, badge: 'Feed', to: '/feed' });
      }
    });
    salesTransfers.forEach((s) => {
      if (
        s.refCode.toLowerCase().includes(q) ||
        (s.invoiceRef ?? '').toLowerCase().includes(q) ||
        s.buyerAlias.toLowerCase().includes(q)
      ) {
        results.push({ label: `${s.refCode}${s.invoiceRef ? ` / ${s.invoiceRef}` : ''}`, sub: `${s.buyerAlias} · ${s.status}`, badge: s.movementType, to: '/sales' });
      }
    });
    return results.slice(0, 12);
  }, [query, animals, breedingRecords, careRecords, feedItems, salesTransfers]);

  const currentNav = NAV_ITEMS.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)));
  const collapsed = settings.sidebarCollapsed;
  const groups: Array<NavItem['group']> = ['Core Operations', 'Insights & Tools', 'System'];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-sidebar)]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="sm" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-serif text-base font-semibold leading-tight truncate text-[#F5F0E6]">
                {settings.productName}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-sidebar-muted)] truncate">
                Legendary One
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button type="button" onClick={() => setMobileOpen(false)} className="text-[var(--text-sidebar-muted)] hover:text-white cursor-pointer" aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button type="button" onClick={toggleSidebar} className="hidden lg:inline-flex text-[var(--text-sidebar-muted)] hover:text-white cursor-pointer" title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group && canAccessModule(activeRole, i.module));
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-sidebar-muted)]">
                  {group}
                </div>
              )}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-[var(--bg-sidebar-active)] text-white'
                              : 'text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-sidebar)]'
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Subtle footer */}
      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-[var(--text-sidebar-muted)]">
        {(!collapsed || isMobile) ? (
          <>
            <div className="font-medium text-[#EDE6D6]/90">Powered by Legendary One</div>
            <div className="mt-0.5 text-[10px] opacity-80">Demo roles · Local storage only</div>
          </>
        ) : (
          <div className="text-center text-[10px]">LO</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 no-print',
          collapsed ? 'w-[68px]' : 'w-[252px]'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-black/50 no-print" onClick={() => setMobileOpen(false)}>
          <aside className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur px-3 sm:px-5 h-14 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)] truncate">
              <span className="font-medium text-[var(--text-secondary)] truncate">{settings.companyName}</span>
              <span>/</span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {currentNav?.label ?? 'Workspace'}
              </span>
            </div>
            <span className="sm:hidden font-serif text-base font-semibold truncate">
              {currentNav?.label ?? settings.productName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--accent-olive)] cursor-pointer"
              title="Global record search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search tags, invoices…</span>
              <kbd className="hidden md:inline rounded bg-[var(--bg-surface)] px-1 text-[10px] border border-[var(--border-subtle)]">
                Ctrl+K
              </kbd>
            </button>

            {/* Branch selector */}
            <div className="hidden sm:flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1">
              <MapPin className="h-3.5 w-3.5 text-[var(--accent-tan)] shrink-0" />
              <select
                aria-label="Select branch"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Branches</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role switcher */}
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1" title="Demo roles — not secure authentication">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-olive)] shrink-0 hidden sm:block" />
              <select
                aria-label="Switch demo role"
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as RoleId)}
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] focus:outline-none max-w-[115px] sm:max-w-[150px] cursor-pointer"
              >
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                aria-label="Local alerts"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--status-danger)] px-1 text-[10px] font-bold text-white">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-40">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                    <span className="text-xs font-semibold">Local Operational Alerts ({alerts.length})</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {alerts.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                        No overdue care logs, low-stock items, or pending approvals.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            navigate(a.to);
                            setNotifOpen(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-[var(--bg-muted)]/60 cursor-pointer flex items-start gap-2"
                        >
                          <span className={cn('mt-1 h-2 w-2 rounded-full shrink-0', a.tone === 'danger' ? 'bg-[var(--status-danger)]' : 'bg-[var(--status-warning)]')} />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--text-primary)] truncate">{a.title}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{a.meta}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              aria-label="Toggle theme"
              title="Switch light/dark appearance"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Subtle demo banner */}
        <div className="bg-[var(--accent-tan-soft)] border-b border-[var(--border-subtle)] px-3 sm:px-5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] no-print">
          <span>
            <strong>Record-only demo:</strong> Synthetic data stored locally in browser · Not veterinary, breeding, feeding, or tax advice.
          </span>
          <span className="font-medium">
            Role: {ROLE_MAP[activeRole].name} (Demo roles — not secure authentication)
          </span>
        </div>

        {/* Route content */}
        <main className="flex-1 px-3 sm:px-6 py-5 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Record Search"
        subtitle="Search animal tags, breeding refs, care logs, feed SKUs, and invoices."
      >
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type tag ID, SKU, buyer alias, or reference code..."
          className="input-field"
        />
        <div className="mt-3 divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
          {query.trim() === '' ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">Start typing to search across all modules.</p>
          ) : searchResults.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No matching records found for “{query}”.</p>
          ) : (
            searchResults.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  navigate(r.to);
                  setSearchOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center justify-between gap-3 py-2.5 px-2 text-left hover:bg-[var(--bg-muted)] rounded-lg cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">{r.label}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">{r.sub}</div>
                </div>
                <Badge tone="olive">{r.badge}</Badge>
              </button>
            ))
          )}
        </div>
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export const AccessDenied: React.FC<{ moduleLabel: string }> = ({ moduleLabel }) => {
  const { activeRole, setActiveRole } = useAppStore();
  return (
    <div className="card-surface p-8 text-center max-w-lg mx-auto mt-10">
      <ShieldAlert className="h-10 w-10 text-[var(--status-warning)] mx-auto mb-3" />
      <h2 className="font-serif text-xl font-semibold">Access Restricted (Demo Role Policy)</h2>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Your current demo role <strong>{ROLE_MAP[activeRole].name}</strong> does not have permission to view <strong>{moduleLabel}</strong>. Switch to another demo role from the header bar or below.
      </p>
      <button
        type="button"
        onClick={() => setActiveRole('super_admin')}
        className="mt-4 inline-flex items-center rounded-lg bg-[var(--accent-olive)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-olive-hover)] cursor-pointer"
      >
        Switch to Super Admin (Demo)
      </button>
    </div>
  );
};
