import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Trade } from '../types/trade';
import { formatPnL, formatPrice, formatSmartAmount } from '../utils/formatters';
import { MonthlyTargetHistory } from './MonthlyTargetHistory';
import { MonthlyTargets, TargetType, makeTarget, monthLabel, monthStats, targetInDollars } from '../utils/monthlyTargets';
import confetti from 'canvas-confetti';
import {
  Target,
  TrendingUp,
  TrendingDown,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Check,
  X,
  History,
  Flame,
  Clock,
  DollarSign,
  Percent,
  Sparkles,
} from 'lucide-react';

interface MonthlyTargetTrackerProps {
  trades: Trade[];
  startingBalance: number;
  /** Targets by month ("YYYY-MM"). Each month has its own; months without one have none. */
  targets: MonthlyTargets;
  onTargetsChange: (next: MonthlyTargets) => void;
}

export const MonthlyTargetTracker: React.FC<MonthlyTargetTrackerProps> = ({ trades, startingBalance, targets, onTargetsChange }) => {
  // This card always shows the current month. Earlier months are in "Past targets".
  const today = useMemo(() => new Date(), []);
  const selectedMonth = useMemo(() => `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`, [today]);
  const celebratedMonthsRef = useRef<Set<string>>(new Set());

  const current = targets[selectedMonth];
  const hasTarget = !!current;
  const targetType: TargetType = current?.type ?? 'dollar';
  const targetValue = current?.amount ?? 0;
  const capitalBase = startingBalance > 0 ? startingBalance : 25000;

  const [showHistory, setShowHistory] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [tempType, setTempType] = useState<TargetType>(targetType);
  const [tempValue, setTempValue] = useState<string>(hasTarget ? String(targetValue) : '');

  const openEditor = () => {
    setTempType(targetType);
    setTempValue(hasTarget ? String(targetValue) : '');
    setIsEditing(true);
  };

  // Saves the target for THIS month only
  const saveTarget = (type: TargetType, val: number) => {
    onTargetsChange({ ...targets, [selectedMonth]: makeTarget(type, val, capitalBase) });
    setTempType(type);
    setTempValue(String(val));
    setIsEditing(false);
  };

  const handleSaveTarget = () => {
    const num = parseFloat(tempValue);
    if (!isNaN(num) && num > 0) saveTarget(tempType, num);
  };

  const handleSelectPreset = (type: TargetType, val: number) => saveTarget(type, val);

  const monthDisplayLabel = monthLabel(selectedMonth);
  const isCurrentMonth = true;

  const monthTrades = useMemo(() => trades.filter((t) => t.status === 'closed'), [trades]);
  const closedTrades = useMemo(
    () => monthTrades.filter((t) => (t.exitDate || t.date || '').startsWith(selectedMonth)),
    [monthTrades, selectedMonth]
  );
  const monthNetPnL = useMemo(() => monthStats(trades, selectedMonth).pnl, [trades, selectedMonth]);

  // Month stats
  const winningTrades = closedTrades.filter((t) => t.outcome === 'win').length;
  const losingTrades = closedTrades.filter((t) => t.outcome === 'loss').length;
  const winRate = closedTrades.length > 0 ? ((winningTrades / closedTrades.length) * 100).toFixed(1) : '0.0';

  const effectiveTargetDollar = current ? targetInDollars(current) : 0;
  const effectiveTargetPct = current ? (current.type === 'percent' ? current.amount : (current.amount / capitalBase) * 100) : 0;

  // Progress metrics
  const progressPercent = useMemo(() => {
    if (effectiveTargetDollar <= 0) return 0;
    return (monthNetPnL / effectiveTargetDollar) * 100;
  }, [monthNetPnL, effectiveTargetDollar]);

  const progressCapped = Math.min(100, Math.max(0, progressPercent));
  const isTargetAchieved = hasTarget && monthNetPnL >= effectiveTargetDollar && effectiveTargetDollar > 0;
  const remainingDollar = Math.max(0, effectiveTargetDollar - monthNetPnL);

  // Time remaining in month
  const daysInMonth = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }, [selectedMonth]);

  const daysRemaining = useMemo(() => {
    if (!isCurrentMonth) return 0;
    return Math.max(0, daysInMonth - today.getDate());
  }, [isCurrentMonth, daysInMonth, today]);

  // Daily required run-rate to reach target
  const dailyNeeded = useMemo(() => {
    if (daysRemaining <= 0 || remainingDollar <= 0) return 0;
    return remainingDollar / daysRemaining;
  }, [daysRemaining, remainingDollar]);

  // Trigger celebratory confetti if target achieved for current month
  useEffect(() => {
    if (isTargetAchieved && isCurrentMonth) {
      if (!celebratedMonthsRef.current.has(selectedMonth)) {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
        });
        celebratedMonthsRef.current.add(selectedMonth);
      }
    }
  }, [isTargetAchieved, isCurrentMonth, selectedMonth]);

  return (
    <div className="bg-surface border border-line rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-3.5 sm:space-y-4">
      {/* Header Bar: Title, Month Selector, and Target Configuration */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-soft pb-3.5">
        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3">
          <div className="p-2 sm:p-2.5 bg-sunken text-brand rounded-xl border border-line-brand shrink-0">
            <Target className="w-4 h-4 sm:w-5 sm:h-5 text-brand" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-ink uppercase tracking-wider">
                Monthly P&amp;L Target
              </h3>
              {!hasTarget ? (
                <span className="px-2 py-0.5 rounded-full bg-surface-alt text-muted text-[10px] font-mono font-bold border border-line shrink-0">NO TARGET</span>
              ) : isTargetAchieved ? (
                <span className="px-2 py-0.5 rounded-full bg-profit-bg text-profit text-[10px] font-mono font-bold border border-profit-line flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3 text-profit" />
                  <span>ACHIEVED</span>
                </span>
              ) : monthNetPnL < 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-loss-bg text-loss text-[10px] font-mono font-bold border border-loss-line shrink-0">
                  DRAWDOWN
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-surface-alt text-brand text-[10px] font-mono font-bold border border-line shrink-0">
                  IN PROGRESS
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-muted mt-0.5 line-clamp-1">
              Goal tracking, monthly run-rate pacing, and execution discipline.
            </p>
          </div>
        </div>

        {/* Edit this month's target, or look at earlier months */}
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto pt-1 sm:pt-0">
          <span className="px-2.5 py-1.5 text-xs font-semibold text-ink-soft bg-surface-alt border border-line rounded-xl">{monthDisplayLabel}</span>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="px-3 py-1.5 bg-surface hover:bg-sunken text-ink-soft border border-line rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <History className="w-3 h-3" />
            <span>Past targets</span>
          </button>
          {!isEditing ? (
            <button
              type="button"
              onClick={openEditor}
              className="px-3 py-1.5 bg-surface-alt hover:bg-sunken text-brand border border-line-brand rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Edit2 className="w-3 h-3 text-brand" />
              <span>{hasTarget ? 'Edit target' : 'Set target'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 text-muted hover:text-ink bg-surface-alt rounded-xl border border-line transition cursor-pointer shrink-0"
              title="Cancel"
              aria-label="Cancel"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Target Configuration Drawer when editing */}
      {isEditing && (
        <div className="p-3.5 bg-canvas border border-line-brand rounded-xl space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-ink-soft flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              <span>Target for {monthDisplayLabel}</span>
            </span>
            <span className="text-faint font-mono text-[11px]">
              Base Balance: ${startingBalance.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            {/* Mode Selector */}
            <div className="sm:col-span-4 grid grid-cols-2 gap-1.5 bg-surface p-1 rounded-xl border border-line">
              <button
                type="button"
                onClick={() => {
                  setTempType('dollar');
                  if (tempType === 'percent') {
                    setTempValue(String(Number(((startingBalance * parseFloat(tempValue || '10')) / 100).toFixed(2))));
                  }
                }}
                className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer flex items-center justify-center gap-1 ${
                  tempType === 'dollar'
                    ? 'bg-brand-solid text-white shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Monetary ($)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTempType('percent');
                  if (tempType === 'dollar') {
                    setTempValue(String(Math.max(0.1, Number(((parseFloat(tempValue || '2500') / startingBalance) * 100).toFixed(1)))));
                  }
                }}
                className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer flex items-center justify-center gap-1 ${
                  tempType === 'percent'
                    ? 'bg-brand-solid text-white shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Percent className="w-3.5 h-3.5" />
                <span>Return (%)</span>
              </button>
            </div>

            {/* Input Value */}
            <div className="sm:col-span-5 relative">
              <span className="absolute left-3 top-2 text-faint font-mono text-sm">
                {tempType === 'dollar' ? '$' : '%'}
              </span>
              <input
                type="number"
                step="any"
                min="0.1"
                value={tempValue}
                onChange={(e) => setTempValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveTarget()}
                placeholder={tempType === 'dollar' ? '2500' : '10'}
                className="w-full bg-surface border border-line-brand rounded-xl pl-8 pr-3 py-1.5 text-sm font-mono text-ink focus:outline-none focus:border-brand"
                autoFocus
              />
            </div>

            {/* Save Button */}
            <div className="sm:col-span-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveTarget}
                className="w-full py-1.5 px-3 bg-brand-solid hover:bg-brand-solid-hover text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Target</span>
              </button>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px] font-mono">
            <span className="text-faint text-[10px] uppercase font-sans font-medium">Quick Presets:</span>
            {[
              { type: 'percent' as const, val: 5, label: '5% ($' + formatSmartAmount(startingBalance * 0.05) + ')' },
              { type: 'percent' as const, val: 10, label: '10% ($' + formatSmartAmount(startingBalance * 0.10) + ')' },
              { type: 'percent' as const, val: 15, label: '15% ($' + formatSmartAmount(startingBalance * 0.15) + ')' },
              { type: 'dollar' as const, val: 1000, label: '$1,000' },
              { type: 'dollar' as const, val: 2500, label: '$2,500' },
              { type: 'dollar' as const, val: 5000, label: '$5,000' },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleSelectPreset(p.type, p.val)}
                className="px-2 py-0.5 bg-surface text-ink-soft hover:text-ink hover:bg-sunken border border-line rounded-md transition cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {!hasTarget && !isEditing && (
        <div className="p-4 bg-surface-alt border border-line-soft rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink">No target set for {monthDisplayLabel}</p>
            <p className="text-xs text-muted mt-0.5">
              Each month has its own target. So far this month: <strong className={monthNetPnL >= 0 ? 'text-profit' : 'text-loss'}>{formatPnL(monthNetPnL)}</strong> from{' '}
              {closedTrades.length} closed trade{closedTrades.length === 1 ? '' : 's'}.
            </p>
          </div>
          <button
            type="button"
            onClick={openEditor}
            className="px-3.5 py-2 bg-brand-solid hover:bg-brand-solid-hover text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
          >
            Set target for {monthDisplayLabel}
          </button>
        </div>
      )}

      {hasTarget && (
        <>
      {/* Progress Bar & Numerical Target Gauge */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 text-xs">
          <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
            <span className="text-xs text-muted font-medium">Realized Net Profit:</span>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-xl sm:text-2xl font-extrabold font-mono tracking-tight ${
                  monthNetPnL >= 0 ? 'text-profit' : 'text-loss'
                }`}
              >
                {monthNetPnL >= 0 ? '+' : '-'}${Math.abs(monthNetPnL).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[11px] sm:text-xs font-mono text-faint">
                / <strong>${effectiveTargetDollar.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5 self-end sm:self-auto">
            <span className="text-xs font-mono font-bold text-brand">
              {progressPercent.toFixed(1)}%
            </span>
            <span className="text-xs text-faint font-sans">achieved</span>
          </div>
        </div>

        {/* Visual Progress Bar with Threshold Milestones */}
        <div className="relative w-full bg-sunken rounded-full h-3.5 overflow-hidden border border-line">
          <div
            className={`h-full transition-all duration-700 ease-out rounded-full ${
              isTargetAchieved
                ? 'bg-gradient-to-r from-profit-solid to-profit-solid'
                : monthNetPnL < 0
                ? 'bg-loss-solid'
                : 'bg-gradient-to-r from-accent to-brand-solid'
            }`}
            style={{ width: `${monthNetPnL < 0 ? Math.min(100, Math.abs(progressPercent)) : progressCapped}%` }}
          />
        </div>

        {/* Milestone Threshold Indicators */}
        <div className="flex justify-between text-[10px] font-mono text-faint px-1">
          <span>$0 (0%)</span>
          <span className="hidden sm:inline">25% (${formatSmartAmount(effectiveTargetDollar * 0.25)})</span>
          <span>50% (${formatSmartAmount(effectiveTargetDollar * 0.5)})</span>
          <span className="hidden sm:inline">75% (${formatSmartAmount(effectiveTargetDollar * 0.75)})</span>
          <span className="font-bold text-brand">100% (${formatSmartAmount(effectiveTargetDollar)})</span>
        </div>
      </div>

      {/* Target Breakdown Statistics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-1 sm:pt-2 text-xs font-mono">
        {/* Metric 1: Remaining to Goal */}
        <div className="p-2.5 sm:p-3 bg-surface-alt rounded-xl border border-line-soft">
          <span className="text-faint block text-[10px] uppercase font-sans font-medium truncate">
            {isTargetAchieved ? 'Surplus' : 'Remaining'}
          </span>
          <span className={`font-bold text-sm sm:text-base block truncate ${isTargetAchieved ? 'text-profit' : 'text-brand'}`}>
            {isTargetAchieved
              ? `+$${(monthNetPnL - effectiveTargetDollar).toFixed(2)}`
              : `$${remainingDollar.toFixed(2)}`}
          </span>
          <span className="text-[10px] text-faint block mt-0.5 font-sans truncate">
            {isTargetAchieved ? 'Target passed' : `${(100 - progressCapped).toFixed(1)}% to go`}
          </span>
        </div>

        {/* Metric 2: Daily Run Rate Required */}
        <div className="p-2.5 sm:p-3 bg-surface-alt rounded-xl border border-line-soft">
          <span className="text-faint block text-[10px] uppercase font-sans font-medium truncate">
            Daily Run Rate
          </span>
          <span className="font-bold text-sm sm:text-base text-ink block truncate">
            {isTargetAchieved ? '$0.00 / day' : daysRemaining > 0 ? `$${dailyNeeded.toFixed(2)}/d` : 'Ended'}
          </span>
          <span className="text-[10px] text-faint block mt-0.5 font-sans truncate">
            {isCurrentMonth ? `${daysRemaining} days left` : 'Past month'}
          </span>
        </div>

        {/* Metric 3: Month Executions */}
        <div className="p-2.5 sm:p-3 bg-surface-alt rounded-xl border border-line-soft">
          <span className="text-faint block text-[10px] uppercase font-sans font-medium truncate">
            Win Rate
          </span>
          <span className="font-bold text-sm sm:text-base text-ink block truncate">
            {winRate}%
          </span>
          <span className="text-[10px] text-faint block mt-0.5 font-sans truncate">
            {winningTrades}W • {losingTrades}L ({closedTrades.length})
          </span>
        </div>

        {/* Metric 4: Target Return % of Capital */}
        <div className="p-2.5 sm:p-3 bg-surface-alt rounded-xl border border-line-soft">
          <span className="text-faint block text-[10px] uppercase font-sans font-medium truncate">
            Target %
          </span>
          <span className="font-bold text-sm sm:text-base text-brand block truncate">
            {effectiveTargetPct.toFixed(1)}%
          </span>
          <span className="text-[10px] text-faint block mt-0.5 font-sans truncate">
            {targetType === 'percent' ? 'Return target' : 'Dollar target'}
          </span>
        </div>
      </div>
        </>
      )}

      <MonthlyTargetHistory open={showHistory} onClose={() => setShowHistory(false)} targets={targets} trades={trades} />
    </div>
  );
};
