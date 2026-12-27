import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  TrendingUp,
  LayoutDashboard,
  BookOpen,
  Calculator,
  Layers,
  Users,
  BarChart3,
  Plus,
  ShieldCheck,
  RotateCcw,
  Wallet,
  Radio,
  CalendarCheck,
  Menu,
  X,
  MoreHorizontal,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { UserMenu } from './UserMenu';
import { ThemeToggle } from './ThemeToggle';
import { Trade } from '../types/trade';

export type TabId = 'dashboard' | 'journal' | 'review' | 'calculator' | 'playbook' | 'analytics' | 'news' | 'friends';

interface NavbarProps {
  activeTab: TabId;
  /** Unread headlines in the live news feed (badge is hidden at 0). */
  newsBadgeCount?: number;
  onSelectTab: (tab: TabId) => void;
  onOpenTradeModal: () => void;
  onOpenChecklistModal: () => void;
  onResetData: () => void;
  accountBalance: number;
  onUpdateBalance: (newBalance: number) => void;
  user: any | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onSyncCloud: () => Promise<void>;
  isSyncing: boolean;
  trades: Trade[];
  onLoadDemoTrades?: () => void;
  onOpenDepositModal?: () => void;
}

type Icon = React.ComponentType<{ className?: string }>;

interface NavEntry {
  /** A tab to open. Omit for pure actions (e.g. the checklist). */
  id?: TabId;
  action?: 'checklist';
  label: string;
  desc: string;
  icon: Icon;
  hasBadge?: boolean;
}

interface NavGroup {
  key: string;
  label: string;
  icon: Icon;
  /** Single-entry groups render as a plain link instead of a dropdown. */
  items: NavEntry[];
}

/**
 * Left sidebar, TradeZella-style. Tab ids are unchanged; only the labels follow TradeZella's wording:
 *   Daily Journal = daily review, Trade Log = every execution, Reports = analytics, Strategies = playbook.
 */
const NAV_GROUPS: NavGroup[] = [
  {
    key: 'main',
    label: 'Main',
    icon: LayoutDashboard,
    items: [
      { id: 'dashboard', label: 'Dashboard', desc: 'Performance at a glance', icon: LayoutDashboard },
      { id: 'review', label: 'Daily Journal', desc: 'Pre-market prep and end-of-day grade', icon: CalendarCheck },
      { id: 'journal', label: 'Trade Log', desc: 'Every execution, filters and CSV import', icon: BookOpen },
      { id: 'analytics', label: 'Reports', desc: 'Edge, expectancy and breakdowns', icon: BarChart3 },
      { id: 'playbook', label: 'Strategies', desc: 'Setups, rules and win rates', icon: Layers },
      { id: 'friends', label: 'Friends', desc: 'Share trades and strategies', icon: Users },
    ],
  },
  {
    key: 'tools',
    label: 'Tools',
    icon: Calculator,
    items: [
      { id: 'calculator', label: 'Risk Sizer', desc: 'Position size from risk and stop', icon: Calculator },
      { action: 'checklist', label: 'Pre-trade Checklist', desc: 'Run your rules before you enter', icon: ShieldCheck },
      { id: 'news', label: 'Market News', desc: 'Live headlines and catalysts', icon: Radio, hasBadge: true },
    ],
  },
];

const Badge: React.FC<{ count: number }> = ({ count }) => (
  <span
    className="min-w-4 h-4 px-1 rounded-full bg-accent text-canvas text-[10px] font-bold font-mono leading-none flex items-center justify-center shrink-0"
    aria-label={`${count} unread news headlines`}
  >
    {count > 9 ? '9+' : count}
  </span>
);

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  newsBadgeCount = 0,
  onSelectTab,
  onOpenTradeModal,
  onOpenChecklistModal,
  onResetData,
  accountBalance,
  user,
  onOpenAuth,
  onSignOut,
  onSyncCloud,
  isSyncing,
  trades,
  onLoadDemoTrades,
  onOpenDepositModal,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);

  const closeAll = useCallback(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, []);

  // Close menus on outside click / Escape
  useEffect(() => {
    if (!openMenu && !mobileOpen) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu, mobileOpen, closeAll]);

  const runEntry = (entry: NavEntry) => {
    closeAll();
    if (entry.action === 'checklist') onOpenChecklistModal();
    else if (entry.id) onSelectTab(entry.id);
  };

  const hasData = trades.length > 0;
  const pageTitle = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ?? 'Dashboard';

  const BrandMark = (
    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-solid to-brand-solid-2 flex items-center justify-center shadow-md shadow-black/20 shrink-0">
      <TrendingUp className="w-[18px] h-[18px] text-white stroke-[2.5]" />
    </div>
  );

  const goHome = () => {
    closeAll();
    onSelectTab('dashboard');
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside aria-label="Sidebar" className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-60 flex-col bg-sidebar text-white">
        <button
          type="button"
          onClick={goHome}
          aria-label="TradePulse - go to dashboard"
          className="flex items-center gap-2.5 px-5 h-16 cursor-pointer select-none text-left shrink-0"
        >
          {BrandMark}
          <span className="text-base font-extrabold tracking-tight">TradePulse</span>
        </button>

        <div className="px-4 pb-3 shrink-0">
          <button
            type="button"
            onClick={onOpenTradeModal}
            className="w-full h-10 rounded-lg bg-brand-solid hover:bg-brand-solid-hover text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden /> Add trade
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.key}>
              {group.key !== 'main' && (
                <div className="px-3 pb-1.5 pt-1 text-xs font-semibold text-white/45">{group.label}</div>
              )}
              <div className="space-y-0.5">
                {group.items.map((entry) => {
                  const EntryIcon = entry.icon;
                  const isActive = entry.id === activeTab;
                  return (
                    <button
                      key={entry.label}
                      type="button"
                      onClick={() => runEntry(entry)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full h-10 flex items-center gap-3 px-3 rounded-lg text-sm font-medium transition cursor-pointer ${
                        isActive ? 'bg-white/12 text-white' : 'text-white/70 hover:bg-sidebar-hover hover:text-white'
                      }`}
                    >
                      <EntryIcon className="w-[18px] h-[18px] shrink-0" />
                      <span className="flex-1 text-left">{entry.label}</span>
                      {entry.hasBadge && newsBadgeCount > 0 && <Badge count={newsBadgeCount} />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Top bar */}
      <header ref={barRef} className="sticky top-0 z-30 bg-surface/90 backdrop-blur-xl border-b border-line">
        <div className="h-14 px-3 sm:px-6 lg:px-8 flex items-center gap-3">
          <button
            type="button"
            onClick={goHome}
            aria-label="TradePulse - go to dashboard"
            className="lg:hidden flex items-center gap-2 cursor-pointer select-none shrink-0"
          >
            {BrandMark}
            <span className="text-[15px] font-extrabold text-ink tracking-tight">TradePulse</span>
          </button>
          <h1 className="hidden lg:block text-lg font-bold text-ink">{pageTitle}</h1>

          <div className="flex-1" />

          <div className="flex items-center gap-2 shrink-0">
            {onOpenDepositModal && (
              <button
                type="button"
                onClick={onOpenDepositModal}
                title="Deposit or withdraw paper capital"
                className="hidden md:flex items-center gap-2 h-9 pl-2.5 pr-3 rounded-lg bg-surface hover:bg-sunken border border-line transition cursor-pointer font-mono text-[13px] font-semibold text-ink"
              >
                <Wallet className="w-3.5 h-3.5 text-faint" />
                <span>${accountBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                closeAll();
                onOpenTradeModal();
              }}
              className="lg:hidden h-9 px-3 bg-brand-solid hover:bg-brand-solid-hover text-white text-[13px] font-bold rounded-lg flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add trade</span>
            </button>

            <div className="hidden lg:flex items-center gap-2">
              <ThemeToggle />
              <PWAInstallButton compact={true} />
            </div>

            <UserMenu
              user={user}
              onOpenAuth={onOpenAuth}
              onSignOut={onSignOut}
              onSyncCloud={onSyncCloud}
              isSyncing={isSyncing}
              trades={trades}
            />

            {/* More: rarely used, destructive actions live here instead of the main bar */}
            <div className="relative hidden lg:block">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={openMenu === 'more'}
                aria-label="More actions"
                onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
                className={`h-9 w-9 rounded-lg flex items-center justify-center border border-line transition cursor-pointer ${
                  openMenu === 'more' ? 'bg-sunken text-ink' : 'text-faint hover:text-ink hover:bg-sunken'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {openMenu === 'more' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-60 p-1.5 bg-surface border border-line-strong rounded-2xl shadow-lg animate-pop-in z-50"
                >
                  {!hasData && onLoadDemoTrades && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeAll();
                        onLoadDemoTrades();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-ink hover:bg-sunken transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-brand" />
                      Load demo data
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAll();
                      onResetData();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-loss hover:bg-loss-bg transition cursor-pointer"
                  >
                    {hasData ? <Trash2 className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                    {hasData ? 'Clear all trades' : 'Reset sample trades'}
                  </button>
                </div>
              )}
            </div>

            {/* Mobile menu toggle */}
            <button
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => {
                setOpenMenu(null);
                setMobileOpen((v) => !v);
              }}
              className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center border border-line text-ink hover:bg-sunken transition cursor-pointer"
            >
              {mobileOpen ? <X className="w-4.5 h-4.5" /> : <Menu className="w-4.5 h-4.5" />}
            </button>
          </div>
        </div>

        {/* Mobile / tablet panel */}
        {mobileOpen && (
          <nav
            aria-label="Main"
            className="lg:hidden absolute inset-x-0 top-full border-t border-line bg-surface shadow-lg animate-fade-in max-h-[calc(100dvh-3.5rem)] overflow-y-auto"
          >
            <div className="px-3 sm:px-6 py-3 space-y-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.key}>
                  {group.key !== 'main' && (
                    <div className="px-2 pb-1.5 text-xs font-semibold text-faint">{group.label}</div>
                  )}
                  <div className="space-y-0.5">
                    {group.items.map((entry) => {
                      const EntryIcon = entry.icon;
                      const isActive = entry.id === activeTab;
                      return (
                        <button
                          key={entry.label}
                          type="button"
                          onClick={() => runEntry(entry)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                            isActive ? 'bg-brand-solid/10 text-brand' : 'text-ink hover:bg-sunken'
                          }`}
                        >
                          <EntryIcon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-brand' : 'text-faint'}`} />
                          <span className="flex-1 text-sm font-semibold">{entry.label}</span>
                          {entry.hasBadge && newsBadgeCount > 0 && <Badge count={newsBadgeCount} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-3 border-t border-line-soft grid grid-cols-2 gap-2">
                {onOpenDepositModal && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      onOpenDepositModal();
                    }}
                    className="col-span-2 flex items-center justify-between px-3 py-2.5 rounded-xl bg-sunken border border-line text-sm font-semibold text-ink cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-faint" /> Paper balance
                    </span>
                    <span className="font-mono">${accountBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <ThemeToggle />
                  <PWAInstallButton compact={true} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    closeAll();
                    if (!hasData && onLoadDemoTrades) onLoadDemoTrades();
                    else onResetData();
                  }}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    !hasData && onLoadDemoTrades
                      ? 'border-line-brand text-brand bg-sunken'
                      : 'border-loss-line text-loss bg-loss-bg-soft'
                  }`}
                >
                  {!hasData && onLoadDemoTrades ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" /> Load demo
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" /> Clear trades
                    </>
                  )}
                </button>
              </div>
            </div>
          </nav>
        )}
      </header>
    </>
  );
};
