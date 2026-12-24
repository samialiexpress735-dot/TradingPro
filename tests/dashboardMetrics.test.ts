import test from 'node:test';
import assert from 'node:assert/strict';
import type { Trade } from '../src/types/trade';
import { filterTradesByRange, dailySeries, dayWinStats, journalScore, rangeStart } from '../src/utils/dashboardMetrics';

const t = (date: string, netPnl: number, status: 'closed' | 'open' = 'closed', exitDate?: string) =>
  ({ id: `${date}-${netPnl}`, date, exitDate: exitDate ?? date, netPnl, status }) as unknown as Trade;
const today = new Date(2026, 11, 23); // 23 Dec 2026 (local)

test('rangeStart gives the first included day', () => {
  assert.equal(rangeStart('all', today), null);
  assert.equal(rangeStart('month', today), '2026-12-01');
  assert.equal(rangeStart('ytd', today), '2026-01-01');
  assert.equal(rangeStart('30d', today), '2026-11-24');
  assert.equal(rangeStart('90d', today), '2026-09-25');
});

test('filterTradesByRange uses the day a trade closed', () => {
  const trades = [t('2026-12-01', 1), t('2026-11-30', 2), t('2026-11-24', 3), t('2026-11-23', 4), t('2026-11-20', 5, 'closed', '2026-12-02')];
  assert.deepEqual(filterTradesByRange(trades, 'month', today).map((x) => x.netPnl), [1, 5]);
  assert.deepEqual(filterTradesByRange(trades, '30d', today).map((x) => x.netPnl), [1, 2, 3, 5]);
  assert.equal(filterTradesByRange(trades, 'all', today).length, 5);
});

test('dailySeries groups closed trades per day with a running total', () => {
  const s = dailySeries([t('2026-12-02', -30), t('2026-12-01', 50), t('2026-12-01', 20), t('2026-12-03', 99, 'open')]);
  assert.deepEqual(s.map((d) => [d.date, d.pnl, d.cumulative, d.tradeCount]), [
    ['2026-12-01', 70, 70, 2],
    ['2026-12-02', -30, 40, 1],
  ]);
});

test('dayWinStats counts winning, losing and flat days', () => {
  const r = dayWinStats([{ date: 'a', pnl: 5, cumulative: 5, tradeCount: 1 }, { date: 'b', pnl: -1, cumulative: 4, tradeCount: 1 }, { date: 'c', pnl: 0, cumulative: 4, tradeCount: 1 }, { date: 'd', pnl: 2, cumulative: 6, tradeCount: 1 }]);
  assert.deepEqual(r, { winningDays: 2, losingDays: 1, flatDays: 1, winPct: 50 });
  assert.equal(dayWinStats([]).winPct, 0);
});

test('journalScore averages three capped axes', () => {
  assert.equal(journalScore({ closedTrades: 10, winRate: 50, winLossRatio: 1, profitFactor: 1 }).score, 50);
  assert.equal(journalScore({ closedTrades: 10, winRate: 80, winLossRatio: 4, profitFactor: Infinity }).score, 93);
  assert.equal(journalScore({ closedTrades: 0, winRate: 0, winLossRatio: 0, profitFactor: 0 }).score, 0);
});
