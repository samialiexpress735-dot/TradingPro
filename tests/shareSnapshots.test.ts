import test from 'node:test';
import assert from 'node:assert/strict';
import type { Strategy, Trade } from '../src/types/trade';
import { buildMonthSnapshot, buildStrategySnapshot, buildTradeSnapshot, snapshotTitle } from '../src/utils/shareSnapshots';
import { makeTarget } from '../src/utils/monthlyTargets';

const trade = (o: Partial<Trade> = {}): Trade =>
  ({
    id: 'secret-id-777', date: '2026-12-01', time: '09:30', exitDate: '2026-12-02', exitTime: '10:00', symbol: 'BTCUSDT', assetClass: 'crypto',
    direction: 'long', status: 'closed', outcome: 'win', entryPrice: 61234.5, exitPrice: 63000.25, quantity: 7.77, stopLoss: 60000, takeProfit: 65000,
    fees: 12.34, grossPnl: 1246.9, netPnl: 1234.56, roi: 2.6, plannedRR: 2, realizedRR: 1.8, strategy: 'Breakout', rating: 5, emotion: 'FOMO',
    notes: 'PRIVATE NOTE about my divorce', chartUrl: 'https://private.example/shot.png', mistake: 'Chased Entry', reviewed: true, ...o,
  }) as unknown as Trade;

const opts = { hideAmounts: true, startingBalance: 50000 };
const strategy: Strategy = { id: 's1', name: 'Breakout', description: 'Buy the break', color: '#112233', rules: ['Volume > 1.5x', 'Stop below retest'] };

test('a hidden trade share carries no money, size, price, id or private text', () => {
  const json = JSON.stringify(buildTradeSnapshot(trade(), opts));
  for (const leak of ['1234', '61234', '63000', '7.77', '12.34', 'secret-id', 'PRIVATE', 'divorce', 'private.example', 'FOMO', 'Chased', '50000', 'quantity', 'netPnl', 'fees']) {
    assert.ok(!json.includes(leak), `leaked: ${leak}`);
  }
  assert.ok(json.includes('"returnPct":2.6') && json.includes('"rMultiple":1.8'));
});

test('showing amounts adds only the money fields, still never notes or ids', () => {
  const snap = buildTradeSnapshot(trade(), { ...opts, hideAmounts: false });
  assert.deepEqual(snap.amounts, { entryPrice: 61234.5, exitPrice: 63000.25, quantity: 7.77, fees: 12.34, netPnl: 1234.56 });
  const json = JSON.stringify(snap);
  for (const leak of ['secret-id', 'PRIVATE', 'private.example', 'FOMO', 'Chased']) assert.ok(!json.includes(leak), leak);
});

test('an imported trade has no R-multiple to share', () => {
  assert.equal(buildTradeSnapshot(trade({ reviewed: false }), opts).rMultiple, null);
});

test('strategy share: rules, stats and a % curve, and nothing in dollars when hidden', () => {
  const trades = [
    trade({ id: 'a', exitDate: '2026-12-01', netPnl: 1000, roi: 1 }),
    trade({ id: 'b', exitDate: '2026-12-02', netPnl: -500, roi: -1, outcome: 'loss' }),
    trade({ id: 'c', exitDate: '2026-12-03', netPnl: 2000, roi: 2 }),
    trade({ id: 'd', strategy: 'Other', netPnl: 99999 }),
  ];
  const snap = buildStrategySnapshot(strategy, trades, opts);
  assert.deepEqual(snap.rules, ['Volume > 1.5x', 'Stop below retest']);
  assert.deepEqual(snap.curvePct, [2, 1, 5]); // 1000/50000, 500/50000, 2500/50000
  assert.deepEqual([snap.stats.trades, snap.stats.wins, snap.stats.losses, snap.stats.winRate], [3, 2, 1, 66.67]);
  assert.equal(snap.stats.profitFactor, 6);
  const json = JSON.stringify(snap);
  for (const leak of ['99999', '2500', '50000', 'amounts', 'netPnl']) assert.ok(!json.includes(leak), leak);
  assert.equal(buildStrategySnapshot(strategy, trades, { ...opts, hideAmounts: false }).amounts?.netPnl, 2500);
});

test('a strategy with no losing trades has no profit factor number (shown as infinity)', () => {
  assert.equal(buildStrategySnapshot(strategy, [trade()], opts).stats.profitFactor, null);
});

test('strategy text is cleaned and capped, and the curve is thinned to keep the share small', () => {
  const many = Array.from({ length: 3000 }, (_, i) => trade({ id: String(i), exitDate: '2026-12-01', netPnl: 1 }));
  const nasty: Strategy = { ...strategy, description: 'x'.repeat(900) + '\u0000\u0007', rules: Array.from({ length: 40 }, (_, i) => `rule ${i}`), color: 'javascript:alert(1)' };
  const snap = buildStrategySnapshot(nasty, many, opts);
  assert.equal(snap.curvePct.length, 100);
  assert.equal(snap.description.length, 500);
  assert.equal(snap.rules.length, 15);
  assert.equal(snap.color, '#6458a0');
  assert.ok(JSON.stringify(snap).length < 65536);
});

test('month share: % return and target progress, dollars only if allowed', () => {
  const today = new Date(2026, 11, 25);
  const trades = [trade({ exitDate: '2026-12-02', netPnl: 1500 }), trade({ exitDate: '2026-11-30', netPnl: 777 })];
  const targets = { '2026-12': makeTarget('dollar', 3000, 0) };
  const snap = buildMonthSnapshot('2026-12', trades, targets, opts, today);
  assert.deepEqual([snap.trades, snap.returnPct, snap.target], [1, 3, { progressPct: 50, status: 'in_progress' }]);
  const json = JSON.stringify(snap);
  for (const leak of ['1500', '3000', '777', '50000', 'amounts']) assert.ok(!json.includes(leak), leak);
  const shown = buildMonthSnapshot('2026-12', trades, targets, { ...opts, hideAmounts: false }, today);
  assert.deepEqual(shown.amounts, { netPnl: 1500, targetAmount: 3000 });
  assert.equal(buildMonthSnapshot('2026-10', trades, targets, opts, today).target, null);
});

test('titles', () => {
  assert.equal(snapshotTitle(buildTradeSnapshot(trade(), opts)), 'BTCUSDT long');
  assert.equal(snapshotTitle(buildStrategySnapshot(strategy, [], opts)), 'Breakout');
  assert.equal(snapshotTitle(buildMonthSnapshot('2026-12', [], {}, opts)), 'December 2026');
});
