import React, { useEffect, useMemo } from 'react';
import { CheckCircle2, Clock, History, X, XCircle, CalendarClock, Users } from 'lucide-react';
import { useShare } from './social/ShareContext';
import { buildMonthSnapshot } from '../utils/shareSnapshots';
import { Trade } from '../types/trade';
import { formatPnL } from '../utils/formatters';
import { MonthlyTargets, TargetRow, TargetStatus, monthLabel, summarizeTargets } from '../utils/monthlyTargets';

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS: Record<TargetStatus, { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }> = {
  achieved: { label: 'Achieved', cls: 'bg-profit-bg text-profit border-profit-line', Icon: CheckCircle2 },
  missed: { label: 'Missed', cls: 'bg-loss-bg text-loss border-loss-line', Icon: XCircle },
  in_progress: { label: 'In progress', cls: 'bg-surface-alt text-brand border-line', Icon: Clock },
  upcoming: { label: 'Upcoming', cls: 'bg-surface-alt text-muted border-line', Icon: CalendarClock },
};

const Row: React.FC<{ r: TargetRow; onShare: () => void }> = ({ r, onShare }) => {
  const st = STATUS[r.status];
  const bar = Math.max(0, Math.min(100, r.progressPct));
  const winRate = r.wins + r.losses > 0 ? Math.round((r.wins / (r.wins + r.losses)) * 100) : null;
  return (
    <li className="p-3.5 bg-surface-alt border border-line-soft rounded-xl">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-ink text-sm">{monthLabel(r.month)}</span>
        <span className="flex items-center gap-2">
          {r.status !== 'upcoming' && (
            <button type="button" onClick={onShare} aria-label={`Share ${monthLabel(r.month)} with friends`} title="Share with friends" className="p-1 rounded-lg text-muted hover:text-brand hover:bg-sunken cursor-pointer">
              <Users className="w-3.5 h-3.5" />
            </button>
          )}
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap ${st.cls}`}>
            <st.Icon className="w-3 h-3" /> {st.label}
          </span>
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 font-mono text-xs">
        <span className={`text-base font-bold ${r.pnl > 0 ? 'text-profit' : r.pnl < 0 ? 'text-loss' : 'text-ink'}`}>{formatPnL(r.pnl)}</span>
        <span className="text-faint">
          target <strong className="text-ink-soft">{money(r.targetDollars)}</strong>
          {r.target.type === 'percent' && <span> ({r.target.amount}%)</span>}
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-sunken overflow-hidden border border-line" role="img" aria-label={`${r.progressPct}% of target`}>
        <div className={`h-full rounded-full ${r.pnl < 0 ? 'bg-loss-solid' : r.status === 'missed' ? 'bg-warn' : 'bg-profit-solid'}`} style={{ width: `${r.pnl < 0 ? Math.min(100, Math.abs(r.progressPct)) : bar}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted font-mono">
        <span>{r.progressPct}% of target</span>
        <span>
          {r.tradeCount} trade{r.tradeCount === 1 ? '' : 's'}
          {winRate !== null && ` · ${winRate}% win`}
        </span>
      </div>
    </li>
  );
};

/** Every month that has a target, newest first, with how each one went. */
export const MonthlyTargetHistory: React.FC<{ open: boolean; onClose: () => void; targets: MonthlyTargets; trades: Trade[] }> = ({ open, onClose, targets, trades }) => {
  const summary = useMemo(() => summarizeTargets(targets, trades), [targets, trades]);
  const { openShare } = useShare();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Past monthly targets"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-lg"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line-soft">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <History className="w-4 h-4 text-brand" /> Monthly targets
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-sunken cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {summary.rows.length === 0 ? (
            <p className="text-sm text-muted py-8 text-center">No targets yet. A target you set for a month will be listed here with how it went.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 bg-surface-alt rounded-xl border border-line-soft">
                  <p className="text-[10px] text-faint">Past months hit</p>
                  <p className="font-mono font-bold text-ink text-sm">
                    {summary.pastAchieved} / {summary.pastCount}
                  </p>
                </div>
                <div className="p-2.5 bg-surface-alt rounded-xl border border-line-soft">
                  <p className="text-[10px] text-faint">Past P&amp;L</p>
                  <p className={`font-mono font-bold text-sm ${summary.pastPnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatPnL(summary.pastPnl)}</p>
                </div>
                <div className="p-2.5 bg-surface-alt rounded-xl border border-line-soft">
                  <p className="text-[10px] text-faint">Past targets total</p>
                  <p className="font-mono font-bold text-ink text-sm">{money(summary.pastTargetTotal)}</p>
                </div>
              </div>
              <ul className="space-y-2.5">
                {summary.rows.map((r) => (
                  <Row key={r.month} r={r} onShare={() => openShare({ kind: 'month', label: monthLabel(r.month), build: (o) => buildMonthSnapshot(r.month, trades, targets, o) })} />
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
