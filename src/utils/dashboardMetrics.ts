import { PerformanceStats, Trade } from '../types/trade';

export type DateRangeKey = 'all' | 'month' | '30d' | '90d' | 'ytd';

export const DATE_RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'month', label: 'This month' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'ytd', label: 'Year to date' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const ymdLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The day a trade counts for: when it closed (open trades: when they opened). */
export const realizedDate = (t: Pick<Trade, 'date' | 'exitDate'>): string => t.exitDate || t.date;

/** First day (YYYY-MM-DD) included in the range, or null for "all time". */
export function rangeStart(range: DateRangeKey, today: Date = new Date()): string | null {
  switch (range) {
    case 'all':
      return null;
    case 'month':
      return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-01`;
    case 'ytd':
      return `${today.getFullYear()}-01-01`;
    case '30d':
    case '90d': {
      const days = range === '30d' ? 29 : 89;
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
      return ymdLocal(d);
    }
  }
}

export function filterTradesByRange(trades: Trade[], range: DateRangeKey, today: Date = new Date()): Trade[] {
  const start = rangeStart(range, today);
  if (!start) return trades;
  return trades.filter((t) => realizedDate(t) >= start);
}

export interface DayPoint {
  date: string;
  pnl: number;
  cumulative: number;
  tradeCount: number;
}

/** One point per trading day (closed trades only), oldest first, with a running total. */
export function dailySeries(trades: Trade[]): DayPoint[] {
  const byDay = new Map<string, { pnl: number; n: number }>();
  for (const t of trades) {
    if (t.status !== 'closed') continue;
    const k = realizedDate(t);
    const e = byDay.get(k) || { pnl: 0, n: 0 };
    e.pnl += t.netPnl;
    e.n += 1;
    byDay.set(k, e);
  }
  let run = 0;
  return [...byDay.keys()]
    .sort()
    .map((date) => {
      const e = byDay.get(date)!;
      run += e.pnl;
      return { date, pnl: Number(e.pnl.toFixed(2)), cumulative: Number(run.toFixed(2)), tradeCount: e.n };
    });
}

export function dayWinStats(series: DayPoint[]) {
  const winningDays = series.filter((d) => d.pnl > 0).length;
  const losingDays = series.filter((d) => d.pnl < 0).length;
  const flatDays = series.length - winningDays - losingDays;
  return { winningDays, losingDays, flatDays, winPct: series.length ? Math.round((winningDays / series.length) * 100) : 0 };
}

const clamp100 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : n > 0 ? 100 : 0);

/**
 * Journal Score (0-100): the average of three 0-100 axes.
 *   Win %            win rate as is
 *   Avg win/loss     average win / average loss, 2.0 or better = 100
 *   Profit factor    gross profit / gross loss, 2.0 or better = 100
 * This is our own formula; TradeZella's Zella Score formula is not public.
 */
export function journalScore(stats: Pick<PerformanceStats, 'closedTrades' | 'winRate' | 'winLossRatio' | 'profitFactor'>) {
  if (!stats.closedTrades) return { score: 0, winPct: 0, rrPct: 0, pfPct: 0 };
  const winPct = clamp100(stats.winRate);
  const rrPct = clamp100((stats.winLossRatio / 2) * 100);
  const pfPct = clamp100((stats.profitFactor / 2) * 100);
  return { score: Math.round((winPct + rrPct + pfPct) / 3), winPct, rrPct, pfPct };
}
