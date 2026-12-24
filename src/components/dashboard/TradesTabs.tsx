import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Zap } from 'lucide-react';
import { Trade } from '../../types/trade';
import { formatPnL } from '../../utils/formatters';
import { realizedDate } from '../../utils/dashboardMetrics';

interface Props {
  trades: Trade[];
  onAddTrade: () => void;
  onNavigateToTab: (tab: 'journal') => void;
  onOpenBinanceSync?: () => void;
  onLoadDemoTrades?: () => void;
}

type Tab = 'recent' | 'open';

const sideTag = (d: Trade['direction']) => (
  <span className={`ml-2 px-1.5 rounded text-[10px] font-bold uppercase ${d === 'long' ? 'bg-profit-bg text-profit' : 'bg-loss-bg text-loss'}`}>{d === 'long' ? 'L' : 'S'}</span>
);

/** "Open positions | Recent trades" card, as on the TradeZella dashboard. */
export const TradesTabs: React.FC<Props> = ({ trades, onAddTrade, onNavigateToTab, onOpenBinanceSync, onLoadDemoTrades }) => {
  const [tab, setTab] = useState<Tab>('recent');

  const open = useMemo(() => trades.filter((t) => t.status === 'open'), [trades]);
  const recent = useMemo(
    () =>
      trades
        .filter((t) => t.status === 'closed')
        .sort((a, b) => `${realizedDate(b)} ${b.exitTime || b.time}`.localeCompare(`${realizedDate(a)} ${a.exitTime || a.time}`))
        .slice(0, 8),
    [trades]
  );

  const tabBtn = (id: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`pb-2 text-sm font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
        tab === id ? 'border-brand-solid text-ink' : 'border-transparent text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );

  if (trades.length === 0) {
    return (
      <div className="p-6 bg-surface-alt rounded-xl border border-dashed border-line-strong text-center">
        <div className="w-10 h-10 rounded-full bg-sunken flex items-center justify-center mx-auto mb-2 text-brand">
          <Plus className="w-5 h-5" />
        </div>
        <h4 className="font-bold text-ink text-xs">Your journal is ready</h4>
        <p className="text-[11px] text-muted mt-1 max-w-xs mx-auto">Log your first trade or import broker statements to activate performance metrics.</p>
        <div className="mt-3.5 flex items-center justify-center gap-2 flex-wrap">
          <button onClick={onAddTrade} className="px-3 py-1.5 bg-brand-solid hover:bg-brand-solid-hover text-white text-xs font-bold rounded-lg transition shadow-xs cursor-pointer flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            <span>Log Trade</span>
          </button>
          {onOpenBinanceSync && (
            <button onClick={onOpenBinanceSync} className="px-3 py-1.5 bg-warn-bg text-brand text-xs font-bold rounded-lg border border-warn-line transition shadow-xs cursor-pointer flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 fill-accent" />
              <span>Import Binance</span>
            </button>
          )}
          {onLoadDemoTrades && (
            <button onClick={onLoadDemoTrades} className="px-3 py-1.5 bg-sunken hover:bg-line text-brand text-xs font-semibold rounded-lg border border-line-brand transition cursor-pointer">
              Load Sample Data
            </button>
          )}
        </div>
      </div>
    );
  }

  const th = 'px-3 py-2 text-xs font-medium whitespace-nowrap text-muted bg-surface-alt first:rounded-l-lg last:rounded-r-lg';
  const td = 'px-3 py-2.5 border-b border-line-soft font-mono text-xs whitespace-nowrap';

  return (
    <div>
      <div className="flex items-end justify-between gap-3 border-b border-line-soft mb-3">
        <div role="tablist" className="flex gap-5">
          {tabBtn('open', `Open positions${open.length ? ` (${open.length})` : ''}`)}
          {tabBtn('recent', 'Recent trades')}
        </div>
      </div>

      {tab === 'recent' ? (
        recent.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">No closed trades yet.</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className={th}>Close date</th>
                <th className={th}>Symbol</th>
                <th className={`${th} text-right`}>Net P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((t) => (
                <tr key={t.id}>
                  <td className={`${td} text-muted`}>{realizedDate(t)}</td>
                  <td className={`${td} font-bold text-ink`}>
                    {t.symbol}
                    {sideTag(t.direction)}
                  </td>
                  <td className={`${td} text-right font-bold ${t.netPnl > 0 ? 'text-profit' : t.netPnl < 0 ? 'text-loss' : 'text-muted'}`}>{formatPnL(t.netPnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : open.length === 0 ? (
        <p className="text-xs text-muted py-6 text-center">No open positions. Trades you log without an exit show up here.</p>
      ) : (
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className={th}>Open date</th>
              <th className={th}>Symbol</th>
              <th className={`${th} text-right`}>Entry × size</th>
            </tr>
          </thead>
          <tbody>
            {open.map((t) => (
              <tr key={t.id}>
                <td className={`${td} text-muted`}>{t.date}</td>
                <td className={`${td} font-bold text-ink`}>
                  {t.symbol}
                  {sideTag(t.direction)}
                </td>
                <td className={`${td} text-right text-ink`}>
                  {t.entryPrice} × {t.quantity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-3 text-right">
        <button onClick={() => onNavigateToTab('journal')} className="text-xs text-brand hover:text-ink inline-flex items-center gap-1 font-semibold transition cursor-pointer">
          <span>View Trade Log</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
