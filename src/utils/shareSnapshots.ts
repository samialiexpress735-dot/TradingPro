import { Strategy, Trade } from '../types/trade';
import { realizedDate } from './dashboardMetrics';
import { MonthlyTargets, monthLabel, summarizeTargets } from './monthlyTargets';

/**
 * What leaves your device when you share. Every snapshot is built from a small allow-list of fields, so notes, screenshots,
 * emotions, mistakes and ids can never be included by accident. With `hideAmounts` no dollar figure, size or price is included:
 * only percentages, R-multiples and counts.
 */
export type ShareKind = 'trade' | 'strategy' | 'month';

export interface ShareOptions {
  hideAmounts: boolean;
  /** Account size, used to turn P&L into % return. It is never included in the snapshot. */
  startingBalance: number;
}

export interface TradeSnapshot {
  v: 1;
  kind: 'trade';
  symbol: string;
  direction: 'long' | 'short';
  assetClass: string;
  openedOn: string;
  closedOn: string;
  strategy: string | null;
  outcome: string;
  /** Return on the position's value, in %. */
  returnPct: number;
  /** null when no stop loss was recorded (imported trades), so no R can be calculated. */
  rMultiple: number | null;
  amounts?: { entryPrice: number; exitPrice: number; quantity: number; fees: number; netPnl: number };
}

export interface StrategySnapshot {
  v: 1;
  kind: 'strategy';
  name: string;
  description: string;
  color: string;
  rules: string[];
  stats: { trades: number; wins: number; losses: number; winRate: number; profitFactor: number | null; avgR: number | null };
  /** Cumulative P&L after each closed trade, in % of the account's starting capital. */
  curvePct: number[];
  amounts?: { netPnl: number; avgWin: number; avgLoss: number; bestTrade: number };
}

export interface MonthSnapshot {
  v: 1;
  kind: 'month';
  month: string;
  label: string;
  trades: number;
  winRate: number;
  profitFactor: number | null;
  returnPct: number;
  /** null when the month had no target. */
  target: { progressPct: number; status: 'achieved' | 'missed' | 'in_progress' | 'upcoming' } | null;
  amounts?: { netPnl: number; targetAmount: number | null };
}

export type ShareSnapshot = TradeSnapshot | StrategySnapshot | MonthSnapshot;

// ------------------------------------------------------------------------------------------------------ helpers

const clean = (s: unknown, max: number): string =>
  String(s ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);

const r2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));
const pctOf = (n: number, base: number) => (base > 0 ? r2((n / base) * 100) : 0);
const MAX_CURVE_POINTS = 100;
const MAX_RULES = 15;

function stats(trades: Trade[]) {
  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl < 0);
  const grossWin = wins.reduce((a, t) => a + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((a, t) => a + t.netPnl, 0));
  const withR = trades.filter((t) => t.reviewed !== false);
  return {
    trades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length ? r2((wins.length / trades.length) * 100) : 0,
    profitFactor: grossLoss > 0 ? r2(grossWin / grossLoss) : null, // null = no losing trades
    avgR: withR.length ? r2(withR.reduce((a, t) => a + (t.realizedRR || 0), 0) / withR.length) : null,
    grossWin,
    grossLoss,
    net: trades.reduce((a, t) => a + t.netPnl, 0),
  };
}

function downsample(points: number[], max: number): number[] {
  if (points.length <= max) return points;
  const out: number[] = [];
  for (let i = 0; i < max; i++) out.push(points[Math.round((i * (points.length - 1)) / (max - 1))]);
  return out;
}

// ------------------------------------------------------------------------------------------------------ builders

export function buildTradeSnapshot(t: Trade, opts: ShareOptions): TradeSnapshot {
  const snap: TradeSnapshot = {
    v: 1,
    kind: 'trade',
    symbol: clean(t.symbol, 24),
    direction: t.direction === 'short' ? 'short' : 'long',
    assetClass: clean(t.assetClass, 16),
    openedOn: clean(t.date, 10),
    closedOn: clean(realizedDate(t), 10),
    strategy: t.strategy ? clean(t.strategy, 60) : null,
    outcome: clean(t.outcome, 12),
    returnPct: r2(t.roi),
    rMultiple: t.reviewed === false ? null : r2(t.realizedRR),
  };
  if (!opts.hideAmounts) {
    snap.amounts = { entryPrice: t.entryPrice, exitPrice: t.exitPrice, quantity: t.quantity, fees: r2(t.fees), netPnl: r2(t.netPnl) };
  }
  return snap;
}

export function buildStrategySnapshot(strategy: Strategy, allTrades: Trade[], opts: ShareOptions): StrategySnapshot {
  const trades = allTrades
    .filter((t) => t.status === 'closed' && t.strategy === strategy.name)
    .sort((a, b) => `${realizedDate(a)} ${a.exitTime || a.time}`.localeCompare(`${realizedDate(b)} ${b.exitTime || b.time}`));
  const s = stats(trades);
  let running = 0;
  const curve = trades.map((t) => {
    running += t.netPnl;
    return pctOf(running, opts.startingBalance);
  });
  const snap: StrategySnapshot = {
    v: 1,
    kind: 'strategy',
    name: clean(strategy.name, 60),
    description: clean(strategy.description, 500),
    color: /^#[0-9a-fA-F]{6}$/.test(strategy.color) ? strategy.color : '#6458a0',
    rules: (strategy.rules || []).slice(0, MAX_RULES).map((r) => clean(r, 200)).filter(Boolean),
    stats: { trades: s.trades, wins: s.wins, losses: s.losses, winRate: s.winRate, profitFactor: s.profitFactor, avgR: s.avgR },
    curvePct: downsample(curve, MAX_CURVE_POINTS),
  };
  if (!opts.hideAmounts) {
    snap.amounts = {
      netPnl: r2(s.net),
      avgWin: s.wins ? r2(s.grossWin / s.wins) : 0,
      avgLoss: s.losses ? r2(s.grossLoss / s.losses) : 0,
      bestTrade: trades.length ? r2(Math.max(...trades.map((t) => t.netPnl))) : 0,
    };
  }
  return snap;
}

export function buildMonthSnapshot(month: string, allTrades: Trade[], targets: MonthlyTargets, opts: ShareOptions, today: Date = new Date()): MonthSnapshot {
  const trades = allTrades.filter((t) => t.status === 'closed' && realizedDate(t).startsWith(month));
  const s = stats(trades);
  const row = summarizeTargets(targets, allTrades, today).rows.find((r) => r.month === month);
  const snap: MonthSnapshot = {
    v: 1,
    kind: 'month',
    month,
    label: monthLabel(month),
    trades: s.trades,
    winRate: s.winRate,
    profitFactor: s.profitFactor,
    returnPct: pctOf(s.net, opts.startingBalance),
    target: row ? { progressPct: row.progressPct, status: row.status } : null,
  };
  if (!opts.hideAmounts) snap.amounts = { netPnl: r2(s.net), targetAmount: row ? row.targetDollars : null };
  return snap;
}

export function snapshotTitle(s: ShareSnapshot): string {
  if (s.kind === 'trade') return `${s.symbol} ${s.direction}`;
  if (s.kind === 'strategy') return s.name;
  return s.label;
}
