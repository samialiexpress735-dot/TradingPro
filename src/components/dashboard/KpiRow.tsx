import React from 'react';
import { PerformanceStats } from '../../types/trade';
import { DayPoint, dayWinStats } from '../../utils/dashboardMetrics';
import { Donut, HalfGauge, WinLossBar } from './DashboardCharts';

const money = (n: number) => `${n < 0 ? '-' : n > 0 ? '+' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Tile: React.FC<{ label: string; children: React.ReactNode; badge?: React.ReactNode; className?: string }> = ({ label, children, badge, className = '' }) => (
  <div className={`bg-surface border border-line rounded-2xl p-4 shadow-xs min-w-0 ${className}`}>
    <div className="flex items-center gap-2 text-xs text-muted">
      <span className="truncate">{label}</span>
      {badge}
    </div>
    {children}
  </div>
);

export const KpiRow: React.FC<{ stats: PerformanceStats; series: DayPoint[] }> = ({ stats, series }) => {
  const net = stats.netProfit;
  const volume = stats.grossProfit + stats.grossLoss;
  const noLoss = stats.grossLoss === 0 && stats.grossProfit > 0;
  const days = dayWinStats(series);
  const empty = stats.closedTrades === 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Tile
          label="Net P&L"
          badge={<span className="px-1.5 py-0.5 rounded-md bg-sunken text-ink-soft text-[10px] font-mono font-bold">{stats.closedTrades}</span>}
        >
          <p className={`mt-2 text-2xl font-bold font-mono ${net > 0 ? 'text-profit' : net < 0 ? 'text-loss' : 'text-ink'}`}>{money(net)}</p>
          <p className="mt-1 text-[11px] text-faint font-mono">Fees: ${stats.totalFees.toFixed(2)}</p>
        </Tile>

        <Tile label="Trade expectancy">
          <p className={`mt-2 text-2xl font-bold font-mono ${stats.expectancy > 0 ? 'text-profit' : stats.expectancy < 0 ? 'text-loss' : 'text-ink'}`}>{money(stats.expectancy)}</p>
          <p className="mt-1 text-[11px] text-faint">Average per trade</p>
        </Tile>

        <Tile label="Profit factor">
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-2xl font-bold font-mono text-ink">{noLoss ? '∞' : stats.profitFactor}</p>
            <HalfGauge greenShare={volume > 0 ? stats.grossProfit / volume : 0} empty={volume === 0} />
          </div>
        </Tile>

        <Tile label="Win %">
          <div className="mt-2 flex items-center justify-between gap-2">
            <div>
              <p className="text-2xl font-bold font-mono text-ink">{empty ? '0' : stats.winRate.toFixed(2)}%</p>
              <p className="mt-1 text-[11px] font-mono font-semibold">
                <span className="text-profit">{stats.winningTrades}W</span> <span className="text-faint">/</span> <span className="text-loss">{stats.losingTrades}L</span>
                {stats.breakEvenTrades > 0 && <span className="text-faint"> / {stats.breakEvenTrades}BE</span>}
              </p>
            </div>
            <Donut wins={stats.winningTrades} losses={stats.losingTrades} flat={stats.breakEvenTrades} size={58} label="Winning versus losing trades" />
          </div>
        </Tile>

        <Tile label="Avg win/loss trade" className="col-span-2 lg:col-span-1">
          <p className="mt-2 text-2xl font-bold font-mono text-ink">{stats.winLossRatio.toFixed(2)}</p>
          <WinLossBar avgWin={stats.averageWin} avgLoss={stats.averageLoss} />
        </Tile>
      </div>

      {/* Secondary stats that the original dashboard showed: kept, but as one quiet strip */}
      <div className="bg-surface border border-line rounded-2xl px-4 py-3 shadow-xs grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3 text-xs">
        <div>
          <p className="text-muted">Day win %</p>
          <p className="mt-0.5 font-mono font-bold text-ink">
            {days.winPct}% <span className="font-semibold text-faint">({days.winningDays}W / {days.losingDays}L days)</span>
          </p>
        </div>
        <div>
          <p className="text-muted">Max drawdown</p>
          <p className="mt-0.5 font-mono font-bold text-loss">
            -${stats.maxDrawdown.toFixed(2)} <span className="font-semibold text-faint">({stats.maxDrawdownPct}%)</span>
          </p>
        </div>
        <div>
          <p className="text-muted">Current streak</p>
          <p className="mt-0.5 font-mono font-bold text-ink">
            {stats.currentStreak.count}{' '}
            <span className={stats.currentStreak.type === 'win' ? 'text-profit' : stats.currentStreak.type === 'loss' ? 'text-loss' : 'text-faint'}>
              {stats.currentStreak.type === 'none' ? 'none' : stats.currentStreak.type}
            </span>{' '}
            <span className="font-semibold text-faint">(best {stats.largestWinStreak}W)</span>
          </p>
        </div>
        <div>
          <p className="text-muted">Best / worst trade</p>
          <p className="mt-0.5 font-mono font-bold">
            <span className="text-profit">{money(stats.bestTrade)}</span> <span className="text-faint">/</span> <span className="text-loss">{money(stats.worstTrade)}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
