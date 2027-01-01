import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Compass,
  ExternalLink,
  FileBarChart2,
  FolderKanban,
  Gavel,
  Handshake,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  Search,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMis } from '../context/MisContext';
import { logout } from '../lib/auth';
import { formatShortDate, isActivityOverdue } from '../shared/calculations';
import type { AppRoute } from '../shared/types';
import { BrandLogo } from './BrandLogo';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Overview' | 'Market & Network' | 'Execution' | 'Governance';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { id: 'dealers', label: 'Dealer Register', icon: Handshake, group: 'Market & Network' },
  { id: 'prospects', label: 'Dealer Prospects', icon: UserCheck, group: 'Market & Network' },
  { id: 'projects', label: 'Project Pipeline', icon: FolderKanban, group: 'Market & Network' },
  { id: 'accounts', label: 'Strategic Accounts', icon: Building2, group: 'Market & Network' },
  { id: 'orders', label: 'Contractor Orders', icon: ClipboardList, group: 'Market & Network' },
  { id: 'bids', label: 'Bid & Competitors', icon: Award, group: 'Market & Network' },
  { id: 'tenders', label: 'Live Tenders', icon: Gavel, group: 'Market & Network' },
  { id: 'intro_mail', label: 'Introduction Mail', icon: Mail, group: 'Market & Network' },
  { id: 'company_profile', label: 'Company Profile', icon: BookOpen, group: 'Market & Network' },
  { id: 'exhibitions', label: 'Exhibitions', icon: CalendarRange, group: 'Market & Network' },
  { id: 'pipeline', label: 'Kanban & My Day', icon: KanbanSquare, group: 'Execution' },
  { id: 'travel', label: 'Travel & Visits', icon: Compass, group: 'Execution' },
  { id: 'visit_reports', label: 'Visit Reports', icon: FileBarChart2, group: 'Execution' },
  { id: 'activities', label: 'Activity Tracker', icon: Activity, group: 'Execution' },
  { id: 'reports', label: 'Reports & Export', icon: BarChart3, group: 'Governance' },
  { id: 'admin', label: 'Admin & Sheets', icon: Settings, group: 'Governance' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    route,
    setRoute,
    syncStatus,
    syncNow,
    userProfile,
    globalSearchOpen,
    setGlobalSearchOpen,
    globalSearchQuery,
    setGlobalSearchQuery,
    branding,
  } = useMis();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentNav =
    route === 'network_map'
      ? { id: 'dealers' as AppRoute, label: 'India Coverage Map', icon: Handshake, group: 'Market & Network' as const }
      : NAV_ITEMS.find((n) => n.id === route) || NAV_ITEMS[0];

  const [expandedGroups, setExpandedGroups] = useState<Record<NavItem['group'], boolean>>(() => ({
    Overview: true,
    'Market & Network': currentNav.group === 'Market & Network',
    Execution: currentNav.group === 'Execution',
    Governance: currentNav.group === 'Governance',
  }));

  useEffect(() => {
    setExpandedGroups((prev) =>
      prev[currentNav.group] ? prev : { ...prev, [currentNav.group]: true }
    );
  }, [currentNav.group]);

  const toggleGroup = (grp: NavItem['group']) => {
    setExpandedGroups((prev) => ({ ...prev, [grp]: !prev[grp] }));
  };

  const notifications = useMemo(() => {
    const overdue = db.Activities.filter((a) => isActivityOverdue(a)).map((a) => ({
      id: a.id,
      title: `Overdue: ${a.description}`,
      sub: `Due ${formatShortDate(a.dueDate)} · ${a.assignedEmployee || 'Unassigned'}`,
      tone: 'red' as const,
      target: 'activities' as AppRoute,
    }));
    const today = new Date().toISOString().slice(0, 10);
    const visits = db.Travel_Plans.filter(
      (v) => v.status === 'Planned' && v.plannedDate && v.plannedDate.slice(0, 10) >= today
    )
      .slice(0, 5)
      .map((v) => ({
        id: v.id,
        title: `Upcoming visit: ${v.entityName}`,
        sub: `${formatShortDate(v.plannedDate)} · ${v.city}, ${v.state}`,
        tone: 'amber' as const,
        target: 'travel' as AppRoute,
      }));
    return [...overdue.slice(0, 5), ...visits];
  }, [db.Activities, db.Travel_Plans]);

  const searchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { id: string; title: string; subtitle: string; module: string; target: AppRoute }[] = [];
    db.Projects.forEach((p) => {
      if (
        [p.id, p.projectName, p.customer, p.epcContractor, p.state, p.sector]
          .join(' ')
          .toLowerCase()
          .includes(q)
      ) {
        results.push({
          id: p.id,
          title: p.projectName,
          subtitle: `${p.sector} · ${p.state} · ${p.customer}`,
          module: 'Projects',
          target: 'projects',
        });
      }
    });
    db.Dealers.forEach((d) => {
      if ([d.id, d.companyName, d.city, d.state, d.territory].join(' ').toLowerCase().includes(q)) {
        results.push({
          id: d.id,
          title: d.companyName,
          subtitle: `${d.territory} · ${d.status}`,
          module: 'Dealers',
          target: 'dealers',
        });
      }
    });
    db.Prospects.forEach((p) => {
      if ([p.id, p.companyName, p.city, p.state, p.businessCategory].join(' ').toLowerCase().includes(q)) {
        results.push({
          id: p.id,
          title: p.companyName,
          subtitle: `${p.city}, ${p.state} · Fit ${p.fitRating}`,
          module: 'Prospects',
          target: 'prospects',
        });
      }
    });
    db.Strategic_Accounts.forEach((a) => {
      if ([a.id, a.companyName, a.sector, a.accountType].join(' ').toLowerCase().includes(q)) {
        results.push({
          id: a.id,
          title: a.companyName,
          subtitle: `${a.accountType} · ${a.sector}`,
          module: 'Accounts',
          target: 'accounts',
        });
      }
    });
    return results.slice(0, 20);
  }, [db.Dealers, db.Projects, db.Prospects, db.Strategic_Accounts, globalSearchQuery]);

  const syncDotClass =
    syncStatus.state === 'Synced'
      ? 'bg-emerald-400'
      : syncStatus.state === 'Updating'
        ? 'bg-amber-400 animate-pulse'
        : syncStatus.state === 'Offline'
          ? 'bg-slate-400'
          : 'bg-red-400';

  const groups: NavItem['group'][] = ['Overview', 'Market & Network', 'Execution', 'Governance'];

  const handleNav = (id: AppRoute) => {
    setRoute(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[var(--brand-canvas)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Corporate Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[var(--brand-primary)] text-slate-100 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <BrandLogo branding={branding} size="md" />
            <div className="text-[10px] tracking-[0.16em] text-slate-300/80 mt-2 uppercase truncate">
              {branding.companySubtitle}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
          {groups.map((grp) => {
            const isOpen = expandedGroups[grp];
            const items = NAV_ITEMS.filter((n) => n.group === grp);
            return (
              <div key={grp}>
                <button
                  type="button"
                  onClick={() => toggleGroup(grp)}
                  className="w-full flex items-center justify-between px-3 py-1.5 mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7D96B2] hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <span>{grp}</span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active =
                        route === item.id || (route === 'network_map' && item.id === 'dealers');
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[var(--brand-secondary)] text-white'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[var(--brand-accent)]' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Real Live Sync Footer */}
        <div className="px-4 py-4 border-t border-white/10 text-[11px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${syncDotClass}`} />
              <span className="font-semibold text-white truncate">{syncStatus.state}</span>
            </div>
            <button
              type="button"
              onClick={() => void syncNow(false, true)}
              className="text-[#9EB4CB] hover:text-white p-1 rounded cursor-pointer"
              title="Sync with Google Sheets now"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncStatus.state === 'Updating' ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
          {syncStatus.lastSyncedAt && (
            <div className="text-[10px] text-[#8EA6BF] font-mono tabular-nums">
              {new Date(syncStatus.lastSyncedAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}{' '}
              · {syncStatus.onlineUsers.length || 1} online
            </div>
          )}
          {syncStatus.spreadsheetUrl && (
            <a
              href={syncStatus.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[var(--brand-accent)] hover:underline font-medium"
            >
              Open Master Sheet
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Sticky Top Header Bar */}
        <header className="sticky top-0 z-20 h-16 bg-[var(--brand-surface)] border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">{branding.companyName}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h2 className="font-semibold text-[var(--brand-primary)] truncate">{currentNav.label}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-500 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden md:inline">Search MIS...</span>
              <span className="hidden md:inline font-mono text-[10px] text-slate-400 pl-2">
                ⌘K
              </span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0B1D34]">Notifications</span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {notifications.length} active
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">
                        No overdue activities or upcoming visits.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setRoute(n.target);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {n.title}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{n.sub}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Role */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[var(--brand-primary)] text-[var(--brand-accent)] flex items-center justify-center text-xs font-bold shrink-0">
                  {(userProfile.displayName || 'V')[0].toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold text-[var(--brand-primary)] max-w-[130px] truncate">
                    {userProfile.displayName}
                  </div>
                  <div className="text-[10px] text-slate-500">{userProfile.role}</div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-3">
                  <div className="pb-3 border-b border-slate-100">
                    <div className="text-xs font-bold text-[var(--brand-primary)]">
                      {userProfile.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {userProfile.email}
                    </div>
                    <div className="text-[11px] text-[var(--brand-accent-strong)] font-medium mt-1">
                      {userProfile.role} · {userProfile.territories}
                    </div>
                  </div>
                  <div className="pt-2 space-y-1">
                    <div className="px-2 py-1 text-[11px] text-slate-500 flex items-center gap-2">
                      <Users className="w-3.5 h-3.5" />
                      {syncStatus.onlineUsers.length || 1} active session(s)
                    </div>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Sync Error Banner */}
        {syncStatus.state === 'Error' && syncStatus.error && (
          <div className="bg-red-50 border-b border-red-200 px-6 py-2.5 flex items-center justify-between gap-4 text-xs text-red-800">
            <span className="truncate">Google Sheets sync error: {syncStatus.error}</span>
            <button
              type="button"
              onClick={() => void syncNow(false, false)}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Retry sync
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      {globalSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071426]/55 flex items-start justify-center pt-[12vh] p-4"
          onClick={() => setGlobalSearchOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search projects, dealers, prospects, EPC accounts..."
                className="flex-1 text-sm focus:outline-none text-[var(--brand-primary)]"
              />
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Esc
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {globalSearchQuery.trim() === '' ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Type to search across {db.Projects.length} projects, {db.Dealers.length}{' '}
                  dealers, {db.Prospects.length} prospects, and{' '}
                  {db.Strategic_Accounts.length} strategic accounts.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No matching records found for &ldquo;{globalSearchQuery}&rdquo;.
                </div>
              ) : (
                searchResults.map((r) => (
                  <button
                    key={`${r.module}-${r.id}`}
                    type="button"
                    onClick={() => {
                      setRoute(r.target);
                      setGlobalSearchOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--brand-primary)] truncate">
                        {r.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{r.subtitle}</div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {r.module} · {r.id}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
