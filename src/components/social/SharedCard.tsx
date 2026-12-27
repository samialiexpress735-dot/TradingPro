import React from 'react';
import { BookOpen, CalendarDays, Copy, Eye, EyeOff, LineChart, Trash2 } from 'lucide-react';
import type { ShareEntry } from '../../lib/social';
import type { MonthSnapshot, StrategySnapshot, TradeSnapshot } from '../../utils/shareSnapshots';
import { formatPnL } from '../../utils/formatters';

const pct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
const tone = (n: number) => (n > 0 ? 'text-profit' : n < 0 ? 'text-loss' : 'text-ink');
const pf = (n: number | null) => (n === null ? '∞' : n.toFixed(2));

const Stat: React.FC<{ label: string; value: React.ReactNode; cls?: string }> = ({ label, value, cls = 'text-ink' }) => (
  <div className="p-2 bg-surface-alt rounded-lg border border-line-soft text-center min-w-0">
    <p className="text-[10px] text-faint truncate">{label}</p>
    <p className={`font-mono font-bold text-sm truncate ${cls}`}>{value}</p>
  </div>
);

/** Cumulative % curve as a small line. */
const Curve: React.FC<{ points: number[] }> = ({ points }) => {
  if (points.length < 2) return null;
  const w = 300;
  const h = 70;
  const min = Math.min(0, ...points);
  const max = Math.max(0, ...points);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * (w - 8) + 4;
  const y = (v: number) => h - 6 - ((v - min) / span) * (h - 12);
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[70px]" role="img" aria-label={`Cumulative return curve, ending at ${pct(last)}`}>
      <line x1="0" x2={w} y1={y(0)} y2={y(0)} className="stroke-line-strong" strokeDasharray="3 3" />
      <path d={d} fill="none" strokeWidth="2" strokeLinejoin="round" className={last >= 0 ? 'stroke-profit-solid' : 'stroke-loss-solid'} />
    </svg>
  );
};

const TradeBody: React.FC<{ s: TradeSnapshot }> = ({ s }) => (
  <div className="space-y-2">
    <div className="flex items-center gap-2 flex-wrap">
      <span className="font-bold font-mono text-ink text-base">{s.symbol}</span>
      <span className={`px-1.5 rounded text-[10px] font-bold uppercase ${s.direction === 'long' ? 'bg-profit-bg text-profit' : 'bg-loss-bg text-loss'}`}>{s.direction}</span>
      {s.strategy && <span className="text-xs text-muted">· {s.strategy}</span>}
    </div>
    <div className="grid grid-cols-3 gap-2">
      <Stat label="Return" value={pct(s.returnPct)} cls={tone(s.returnPct)} />
      <Stat label="R-multiple" value={s.rMultiple === null ? '—' : `${s.rMultiple > 0 ? '+' : ''}${s.rMultiple}R`} cls={s.rMultiple === null ? 'text-faint' : tone(s.rMultiple)} />
      <Stat label="Closed" value={s.closedOn} />
    </div>
    {s.amounts && (
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Net P&L" value={formatPnL(s.amounts.netPnl)} cls={tone(s.amounts.netPnl)} />
        <Stat label="Entry → exit" value={`${s.amounts.entryPrice} → ${s.amounts.exitPrice}`} />
        <Stat label="Size" value={s.amounts.quantity} />
      </div>
    )}
  </div>
);

const StrategyBody: React.FC<{ s: StrategySnapshot; onCopy?: (s: StrategySnapshot) => void }> = ({ s, onCopy }) => (
  <div className="space-y-3">
    {s.description && <p className="text-xs text-muted">{s.description}</p>}
    {s.rules.length > 0 && (
      <ul className="space-y-1">
        {s.rules.map((r, i) => (
          <li key={i} className="text-xs text-ink-soft flex gap-2">
            <span className="text-profit">✓</span>
            <span>{r}</span>
          </li>
        ))}
      </ul>
    )}
    <div className="grid grid-cols-4 gap-2">
      <Stat label="Trades" value={s.stats.trades} />
      <Stat label="Win rate" value={`${s.stats.winRate}%`} />
      <Stat label="Profit factor" value={pf(s.stats.profitFactor)} />
      <Stat label="Avg R" value={s.stats.avgR === null ? '—' : s.stats.avgR} cls={s.stats.avgR === null ? 'text-faint' : tone(s.stats.avgR)} />
    </div>
    <Curve points={s.curvePct} />
    {s.amounts && (
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Net P&L" value={formatPnL(s.amounts.netPnl)} cls={tone(s.amounts.netPnl)} />
        <Stat label="Avg win" value={formatPnL(s.amounts.avgWin)} cls="text-profit" />
        <Stat label="Avg loss" value={formatPnL(-s.amounts.avgLoss)} cls="text-loss" />
      </div>
    )}
    {onCopy && (
      <button type="button" onClick={() => onCopy(s)} className="px-3 py-1.5 text-xs font-semibold text-brand border border-line-brand bg-surface-alt hover:bg-sunken rounded-lg flex items-center gap-1.5 cursor-pointer">
        <Copy className="w-3 h-3" /> Copy rules to my strategies
      </button>
    )}
  </div>
);

const MonthBody: React.FC<{ s: MonthSnapshot }> = ({ s }) => (
  <div className="space-y-2">
    <div className="grid grid-cols-4 gap-2">
      <Stat label="Return" value={pct(s.returnPct)} cls={tone(s.returnPct)} />
      <Stat label="Trades" value={s.trades} />
      <Stat label="Win rate" value={`${s.winRate}%`} />
      <Stat label="Profit factor" value={pf(s.profitFactor)} />
    </div>
    {s.target && (
      <div>
        <div className="flex justify-between text-[11px] text-muted mb-1">
          <span>Target: {s.target.status.replace('_', ' ')}</span>
          <span className="font-mono">{s.target.progressPct}%</span>
        </div>
        <div className="h-2 rounded-full bg-sunken overflow-hidden border border-line">
          <div className={`h-full ${s.target.status === 'achieved' ? 'bg-profit-solid' : s.target.status === 'missed' ? 'bg-warn' : 'bg-brand-solid'}`} style={{ width: `${Math.max(0, Math.min(100, s.target.progressPct))}%` }} />
        </div>
      </div>
    )}
    {s.amounts && (
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Net P&L" value={formatPnL(s.amounts.netPnl)} cls={tone(s.amounts.netPnl)} />
        <Stat label="Target amount" value={s.amounts.targetAmount === null ? '—' : `$${s.amounts.targetAmount.toLocaleString()}`} />
      </div>
    )}
  </div>
);

const KIND: Record<string, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  trade: { label: 'Trade', Icon: LineChart },
  strategy: { label: 'Strategy', Icon: BookOpen },
  month: { label: 'Month', Icon: CalendarDays },
};

interface Props {
  share: ShareEntry;
  /** 'withMe' shows who shared it; 'mine' shows who can see it and a revoke button. */
  mode: 'withMe' | 'mine';
  onRevoke?: (id: string) => void;
  onCopyStrategy?: (s: StrategySnapshot) => void;
}

export const SharedCard: React.FC<Props> = ({ share, mode, onRevoke, onCopyStrategy }) => {
  const k = KIND[share.kind] ?? KIND.trade;
  const snap = share.snapshot;
  return (
    <article className={`p-4 bg-surface border border-line rounded-2xl shadow-xs space-y-3 ${share.revokedAt ? 'opacity-60' : ''}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-brand">
            <k.Icon className="w-3.5 h-3.5" /> {k.label}
            <span className="text-faint font-normal">· {new Date(share.createdAt).toLocaleDateString()}</span>
          </p>
          <h3 className="font-bold text-ink text-sm truncate">{share.title}</h3>
          {mode === 'withMe' && share.owner && (
            <p className="text-xs text-muted">
              from {share.owner.displayName} <span className="text-faint">@{share.owner.handle}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span title={share.hideAmounts ? 'Dollar amounts are hidden' : 'Dollar amounts are included'} className="text-faint">
            {share.hideAmounts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </span>
          {mode === 'mine' && !share.revokedAt && onRevoke && (
            <button type="button" onClick={() => onRevoke(share.id)} className="p-1.5 rounded-lg text-muted hover:text-loss hover:bg-loss-bg cursor-pointer" aria-label={`Stop sharing ${share.title}`} title="Stop sharing">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>
      {mode === 'mine' && (
        <p className="text-[11px] text-muted">
          {share.revokedAt ? 'No longer shared' : share.audience === 'friends' ? 'Visible to all your friends' : 'Visible to the friends you picked'}
        </p>
      )}
      {snap.kind === 'trade' && <TradeBody s={snap} />}
      {snap.kind === 'strategy' && <StrategyBody s={snap} onCopy={mode === 'withMe' ? onCopyStrategy : undefined} />}
      {snap.kind === 'month' && <MonthBody s={snap} />}
    </article>
  );
};
