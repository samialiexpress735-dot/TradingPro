import { test } from 'node:test';
import assert from 'node:assert/strict';

import { generateEquityCurve, calculateStats } from '../src/utils/calculations';
import { migrateLegacyCapital, netCashFlow } from '../src/utils/capitalLedger';
import type { Trade, CapitalTransaction } from '../src/types/trade';

const near = (a: number, b: number, tol = 0.011) => assert.ok(Math.abs(a - b) <= tol, `${a} !~ ${b}`);

let n = 0;
function trade(date: string, netPnl: number, time = '10:00'): Trade {
  n++;
  return {
    id: `t${n}`,
    symbol: 'TEST',
    status: 'closed',
    date,
    time,
    netPnl,
    outcome: netPnl > 0 ? 'win' : netPnl < 0 ? 'loss' : 'breakeven',
    fees: 0,
  } as unknown as Trade;
}

function tx(id: string, date: string, type: 'deposit' | 'withdrawal', amount: number): CapitalTransaction {
  return { id, date, type, amount, balanceBefore: 0, balanceAfter: 0, ledger: true };
}

// Local-time ISO so the tests do not depend on the machine's timezone.
const at = (day: string, time = '12:00') => new Date(`${day}T${time}:00`).toISOString();

test('no cash flows: identical to the old curve, return = P&L / starting balance', () => {
  const c = generateEquityCurve([trade('2026-01-02', 1000), trade('2026-01-03', -400)], 25000);
  assert.deepEqual(c.map((p) => p.equity), [25000, 26000, 25600]);
  assert.deepEqual(c.map((p) => p.capital), [25000, 25000, 25000]);
  near(c[2].returnPct, 2.4);
  assert.equal(c[2].drawdown, 400);
  assert.ok(c.every((p) => p.cashFlow === undefined));
});

test('a deposit is a step on its own date; the past is untouched', () => {
  const trades = [trade('2026-01-02', 1000), trade('2026-01-10', 500)];
  const before = generateEquityCurve(trades, 25000);
  const after = generateEquityCurve(trades, 25000, [tx('d1', at('2026-01-05'), 'deposit', 5000)]);

  // points before the deposit are identical
  assert.equal(after[0].equity, before[0].equity);
  assert.equal(after[1].equity, before[1].equity);
  // then a step, then trades continue from the new level
  assert.deepEqual(after.map((p) => p.equity), [25000, 26000, 31000, 31500]);
  assert.equal(after[2].cashFlow, 5000);
  assert.equal(after[2].cashFlowType, 'deposit');
  assert.equal(after[2].txId, 'd1');
  assert.equal(after[2].pnl, 0);
  assert.deepEqual(after.map((p) => p.capital), [25000, 25000, 30000, 30000]);
});

test('a withdrawal steps down and is not a drawdown', () => {
  const c = generateEquityCurve(
    [trade('2026-01-02', 2000), trade('2026-01-10', 300)],
    10000,
    [tx('w1', at('2026-01-05'), 'withdrawal', 4000)]
  );
  assert.deepEqual(c.map((p) => p.equity), [10000, 12000, 8000, 8300]);
  assert.equal(c[2].drawdown, 0); // at peak (12000) before; still at the (shifted) peak after
  assert.equal(c[3].drawdown, 0);
});

test('a deposit is not a new high: drawdown is the same before and after it', () => {
  const c = generateEquityCurve(
    [trade('2026-01-02', 1000), trade('2026-01-03', -600), trade('2026-01-20', 100)],
    10000,
    [tx('d1', at('2026-01-10'), 'deposit', 50000)]
  );
  // equity 10000 -> 11000 (peak) -> 10400 (dd 600) -> deposit -> 60400 (dd still 600) -> 60500 (dd 500)
  assert.deepEqual(c.map((p) => p.drawdown), [0, 0, 600, 600, 500]);
});

test('drawdown while a withdrawal happens mid-drawdown stays the trading drawdown', () => {
  const c = generateEquityCurve(
    [trade('2026-01-02', 3000), trade('2026-01-03', -1000), trade('2026-01-20', -500)],
    10000,
    [tx('w1', at('2026-01-10'), 'withdrawal', 5000)]
  );
  // 10000 -> 13000 -> 12000 (dd 1000) -> withdraw 5000 -> 7000 (dd 1000) -> 6500 (dd 1500)
  assert.deepEqual(c.map((p) => p.equity), [10000, 13000, 12000, 7000, 6500]);
  assert.deepEqual(c.map((p) => p.drawdown), [0, 0, 1000, 1000, 1500]);
});

test('Net P&L, win rate and expectancy do not depend on cash flows', () => {
  const trades = [trade('2026-01-02', 1000), trade('2026-01-03', -400), trade('2026-01-04', 250)];
  const stats = calculateStats(trades);
  assert.equal(stats.netProfit, 850);
  // a stats object is computed from trades only; same input, same output regardless of the ledger
  assert.deepEqual(calculateStats(trades), stats);
  const curve = generateEquityCurve(trades, 10000, [tx('d', at('2026-01-03', '09:00'), 'deposit', 7000)]);
  const last = curve[curve.length - 1];
  near(last.equity - last.capital, stats.netProfit); // P&L view = pure trading result
});

test('return % is time-weighted: depositing later does not rewrite earlier returns', () => {
  const trades = [trade('2026-01-02', 2500), trade('2026-01-20', 0.0001)];
  const noDeposit = generateEquityCurve(trades, 25000);
  const withDeposit = generateEquityCurve(trades, 25000, [tx('d1', at('2026-01-10'), 'deposit', 25000)]);
  // +2500 on 25000 = 10% before the deposit; the deposit must not change that
  near(withDeposit[1].returnPct, 10);
  near(withDeposit[2].returnPct, 10); // right after the deposit
  near(withDeposit[withDeposit.length - 1].returnPct, noDeposit[noDeposit.length - 1].returnPct, 0.02);
});

test('return % compounds across stretches with different capital', () => {
  // +10% on 10000 (=11000), deposit 11000 (=22000), then -10% (=19800)
  const c = generateEquityCurve(
    [trade('2026-01-02', 1000), trade('2026-01-20', -2200)],
    10000,
    [tx('d1', at('2026-01-10'), 'deposit', 11000)]
  );
  assert.equal(c[c.length - 1].equity, 19800);
  near(c[c.length - 1].returnPct, (1.1 * 0.9 - 1) * 100); // -1%, not "profit / capital"
});

test('a cash flow on the same day as a trade is ordered by its timestamp', () => {
  const trades = [trade('2026-01-05', 100, '09:00'), trade('2026-01-05', 100, '15:00')];
  const c = generateEquityCurve(trades, 1000, [tx('d1', at('2026-01-05', '12:00'), 'deposit', 500)]);
  assert.deepEqual(c.map((p) => p.equity), [1000, 1100, 1600, 1700]);
});

test('a flow earlier than the first trade starts the curve on that date', () => {
  const c = generateEquityCurve([trade('2026-02-01', 100)], 1000, [tx('d1', at('2026-01-15'), 'deposit', 500)]);
  assert.equal(c[0].date, '2026-01-15');
  assert.deepEqual(c.map((p) => p.equity), [1000, 1500, 1600]);
});

test('only cash flows, no trades', () => {
  const c = generateEquityCurve([], 1000, [tx('d1', at('2026-01-15'), 'deposit', 500)]);
  assert.deepEqual(c.map((p) => p.equity), [1000, 1500]);
  assert.equal(c[1].returnPct, 0);
});

test('removing a transaction removes its step and its effect on the balance', () => {
  const trades = [trade('2026-01-02', 1000)];
  const txs = [tx('d1', at('2026-01-05'), 'deposit', 5000), tx('w1', at('2026-01-06'), 'withdrawal', 2000)];
  const full = generateEquityCurve(trades, 25000, txs);
  assert.equal(full[full.length - 1].equity, 25000 + 1000 + 3000);
  const afterDelete = generateEquityCurve(trades, 25000, txs.filter((t) => t.id !== 'd1'));
  assert.equal(afterDelete[afterDelete.length - 1].equity, 25000 + 1000 - 2000);
  assert.ok(!afterDelete.some((p) => p.txId === 'd1'));
  assert.equal(netCashFlow(txs.filter((t) => t.id !== 'd1')), -2000);
});

test('blowing the account to zero does not produce NaN', () => {
  const c = generateEquityCurve([trade('2026-01-02', -1000)], 1000, [tx('d1', at('2026-01-03'), 'deposit', 500)]);
  assert.ok(c.every((p) => Number.isFinite(p.returnPct) && Number.isFinite(p.equity)));
});

test('legacy migration keeps today\'s balance but recovers the real starting capital', () => {
  // old model: started at 25000, deposited 5000 and withdrew 1000 -> startingBalance became 29000
  const legacy: CapitalTransaction[] = [
    { id: 'a', date: at('2026-01-05'), type: 'deposit', amount: 5000, balanceBefore: 0, balanceAfter: 0 },
    { id: 'b', date: at('2026-01-06'), type: 'withdrawal', amount: 1000, balanceBefore: 0, balanceAfter: 0 },
  ];
  const m = migrateLegacyCapital(29000, legacy);
  assert.equal(m.migrated, true);
  assert.equal(m.startingBalance, 25000);
  assert.ok(m.transactions.every((t) => t.ledger));
  assert.equal(m.startingBalance + netCashFlow(m.transactions), 29000); // balance unchanged

  // idempotent: running it again changes nothing
  const again = migrateLegacyCapital(m.startingBalance, m.transactions);
  assert.equal(again.migrated, false);
  assert.equal(again.startingBalance, 25000);

  // mixed: only unflagged entries are migrated
  const mixed = migrateLegacyCapital(25000, [...m.transactions, tx('c', at('2026-01-07'), 'deposit', 100)]);
  assert.equal(mixed.migrated, false);
});
