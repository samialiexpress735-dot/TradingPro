import React, { useMemo, useState } from 'react';
import { Trade, PerformanceStats, EquityPoint } from '../types/trade';
import { EquityChart } from './EquityChart';
import { CalendarHeatmap } from './CalendarHeatmap';
import { MonthlyTargetTracker } from './MonthlyTargetTracker';
import { DisciplineLeakCard } from './DisciplineLeakCard';
import { DailyLossLimitCard } from './DailyLossLimitCard';
import { DailyLossLimitState } from '../hooks/useDailyLossLimit';
import { formatPnL, formatSmartAmount } from '../utils/formatters';
import { StatCard } from './StatCard';
import { MarketWatchWidget } from './MarketWatchWidget';
import { KpiRow } from './dashboard/KpiRow';
import { TradesTabs } from './dashboard/TradesTabs';
import { CumulativePnlChart, DailyPnlBars, ScoreRadar } from './dashboard/DashboardCharts';
import { DATE_RANGE_OPTIONS, DateRangeKey, dailySeries, filterTradesByRange, journalScore } from '../utils/dashboardMetrics';
import { calculateStats } from '../utils/calculations';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Award,
  AlertTriangle,
  Target,
  ArrowRight,
  Plus,
  ShieldCheck,
  Zap,
  Sparkles,
  CalendarCheck,
  Wallet,
  Globe,
} from 'lucide-react';

interface DashboardProps {
  stats: PerformanceStats;
  trades: Trade[];
  equityData: EquityPoint[];
  startingBalance: number;
  /** Capital put into the account so far (starting capital + net deposits/withdrawals). */
  capitalBase?: number;
  userId?: string;
  monthlyTargetAmount?: number;
  monthlyTargetType?: 'dollar' | 'percent';
  onTargetChange?: (type: 'dollar' | 'percent', val: number) => void;
  dailyLimit?: DailyLossLimitState;
  onAddTrade: () => void;
  onOpenChecklist: () => void;
  onNavigateToTab: (tab: 'dashboard' | 'journal' | 'review' | 'calculator' | 'playbook' | 'analytics' | 'news') => void;
  onNavigateToJournalWithFilter?: (filterMistake: string) => void;
  onSelectDate: (date: string) => void;
  onLoadDemoTrades?: () => void;
  onOpenBinanceSync?: () => void;
  onOpenDepositModal?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  stats,
  trades,
  equityData,
  startingBalance,
  capitalBase,
  userId,
  monthlyTargetAmount,
  monthlyTargetType,
  onTargetChange,
  dailyLimit,
  onAddTrade,
  onOpenChecklist,
  onNavigateToTab,
  onNavigateToJournalWithFilter,
  onSelectDate,
  onLoadDemoTrades,
  onOpenBinanceSync,
  onOpenDepositModal,
}) => {
  const isNetPositive = stats.netProfit >= 0;
  // Everything in the KPI row and the P&L charts follows the selected date range
  const [range, setRange] = useState<DateRangeKey>('all');
  const rangeTrades = useMemo(() => filterTradesByRange(trades, range), [trades, range]);
  const rangeStats = useMemo(() => calculateStats(rangeTrades), [rangeTrades]);
  const series = useMemo(() => dailySeries(rangeTrades), [rangeTrades]);
  const score = useMemo(() => journalScore(rangeStats), [rangeStats]);
  const hasClosed = trades.some((t) => t.status === 'closed');

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Page header: title on the left, only the actions that are NOT in the main nav on the right */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="sr-only" htmlFor="dashboard-range">Date range</label>
          <select
            id="dashboard-range"
            value={range}
            onChange={(e) => setRange(e.target.value as DateRangeKey)}
            className="h-9 pl-3 pr-8 bg-surface border border-line-strong rounded-lg text-xs font-semibold text-ink-soft cursor-pointer hover:bg-sunken"
          >
            {DATE_RANGE_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>{o.label}</option>
            ))}
          </select>
          <p className="text-xs text-muted">
            {rangeStats.closedTrades} closed trade{rangeStats.closedTrades === 1 ? '' : 's'} · realized P&amp;L across all accounts
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenDepositModal && (
            <button
              onClick={onOpenDepositModal}
              className="h-9 px-3 bg-surface hover:bg-sunken text-ink-soft text-xs font-semibold rounded-lg border border-line-strong flex items-center gap-1.5 transition cursor-pointer"
              title="Deposit or withdraw simulated paper funds"
            >
              <Wallet className="w-3.5 h-3.5 text-faint shrink-0" />
              <span>Deposit / Withdraw</span>
            </button>
          )}
          <button
            onClick={onOpenChecklist}
            className="h-9 px-3 bg-surface hover:bg-sunken text-ink-soft text-xs font-semibold rounded-lg border border-line-strong flex items-center gap-1.5 transition cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-profit shrink-0" />
            <span>Checklist</span>
          </button>
        </div>
      </div>

      <KpiRow stats={rangeStats} series={series} />

      {/* Daily loss limit: slim full-width guard rail */}
      {dailyLimit && <DailyLossLimitCard limit={dailyLimit} />}

      {/* Journal score, cumulative P&L and daily P&L for the selected range */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-3 bg-surface border border-line rounded-2xl p-5 shadow-xs min-w-0" aria-label="Journal score">
          <h2 className="text-sm font-bold text-ink mb-2">Journal Score</h2>
          <ScoreRadar score={score.score} winPct={score.winPct} rrPct={score.rrPct} pfPct={score.pfPct} />
        </section>
        <section className="lg:col-span-5 bg-surface border border-line rounded-2xl p-5 shadow-xs min-w-0" aria-label="Daily net cumulative P&L">
          <h2 className="text-sm font-bold text-ink mb-1">Daily net cumulative P&amp;L</h2>
          <CumulativePnlChart series={series} />
        </section>
        <section className="lg:col-span-4 bg-surface border border-line rounded-2xl p-5 shadow-xs min-w-0" aria-label="Net daily P&L">
          <h2 className="text-sm font-bold text-ink mb-1">Net daily P&amp;L</h2>
          <DailyPnlBars series={series} />
        </section>
      </div>

      {/* Main area: equity curve (wide) beside today's risk + latest executions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className="lg:col-span-8 min-w-0 flex flex-col">
      {/* Main Row: Equity Curve Chart */}
      <EquityChart data={equityData} startingBalance={startingBalance} />
        </div>

        <div className="lg:col-span-4 min-w-0 flex flex-col gap-4 sm:gap-6">
        {/* Latest executions */}
        <div className="flex-1 bg-surface border border-line rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <TradesTabs
            trades={trades}
            onAddTrade={onAddTrade}
            onNavigateToTab={onNavigateToTab}
            onOpenBinanceSync={onOpenBinanceSync}
            onLoadDemoTrades={onLoadDemoTrades}
          />

          {/* Quick Market Catalyst Intelligence Callout */}
          <div className="mt-4 pt-4 border-t border-line-soft flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Zap className="w-4 h-4 text-accent" />
              <span>High-impact catalysts can spike volatility</span>
            </div>
            <button
              onClick={() => onNavigateToTab('news')}
              className="px-3 py-1 bg-sunken hover:bg-line text-brand text-xs font-semibold rounded-lg border border-line-brand transition cursor-pointer"
            >
              Analyze News Catalysts
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* Second row: when you trade (calendar) beside what it costs you (execution leaks) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className={`${hasClosed ? 'lg:col-span-7' : 'lg:col-span-12'} min-w-0`}>
          <CalendarHeatmap trades={trades} onSelectDate={onSelectDate} />
        </div>
        {hasClosed && (
          <div className="lg:col-span-5 min-w-0 flex flex-col [&>*]:flex-1">
            <DisciplineLeakCard
        trades={trades}
        onNavigateToTab={onNavigateToTab}
        onNavigateToJournalWithFilter={onNavigateToJournalWithFilter}
      />
          </div>
        )}
      </div>

      {/* Market Watch widget (replaces the old top ticker bar) */}
      <MarketWatchWidget />

      {/* Goal tracker */}
      <MonthlyTargetTracker
        trades={trades}
        startingBalance={capitalBase ?? startingBalance}
        userId={userId}
        initialTargetAmount={monthlyTargetAmount}
        initialTargetType={monthlyTargetType}
        onTargetChange={onTargetChange}
      />
    </div>
  );
};
