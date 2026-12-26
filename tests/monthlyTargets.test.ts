import test from 'node:test';
import assert from 'node:assert/strict';
import type { Trade } from '../src/types/trade';
import { makeTarget, monthKeyOf, sanitizeTargets, summarizeTargets, targetInDollars, monthStats } from '../src/utils/monthlyTargets';

const t = (date: string, netPnl: number, status: 'closed' | 'open' = 'closed', exitDate?: string) =>
  ({ id: `${date}-${netPnl}-${Math.random()}`, date, exitDate: exitDate ?? date, netPnl, status }) as unknown as Trade;
const today = new Date(2026, 11, 25); // 25 Dec 2026

test('monthKeyOf', () => assert.equal(monthKeyOf(today), '2026-12'));

test('a percent target freezes the capital it was set against', () => {
  const tgt = makeTarget('percent', 10, 25000);
  assert.equal(targetInDollars(tgt), 2500);
  assert.equal(targetInDollars({ type: 'percent', amount: 10 }), 0); // no base: unusable, not a guess
  assert.equal(targetInDollars(makeTarget('dollar', 1500, 25000)), 1500);
});

test('monthStats counts trades on the day they closed, closed trades only', () => {
  const trades = [t('2026-11-30', 100, 'closed', '2026-12-02'), t('2026-12-05', -40), t('2026-12-06', 999, 'open'), t('2026-11-10', 7)];
  const s = monthStats(trades, '2026-12');
  assert.deepEqual([s.pnl, s.tradeCount, s.wins, s.losses], [60, 2, 1, 1]);
});

test('every month keeps its own target and status', () => {
  const targets = {
    '2026-09': makeTarget('dollar', 500, 0),
    '2026-10': makeTarget('dollar', 2000, 0),
    '2026-12': makeTarget('dollar', 300, 0),
    '2027-01': makeTarget('dollar', 800, 0),
  };
  const trades = [t('2026-09-10', 650), t('2026-10-10', 900), t('2026-12-03', 120)];
  const s = summarizeTargets(targets, trades, today);
  assert.deepEqual(s.rows.map((r) => [r.month, r.targetDollars, r.pnl, r.status]), [
    ['2027-01', 800, 0, 'upcoming'],
    ['2026-12', 300, 120, 'in_progress'],
    ['2026-10', 2000, 900, 'missed'],
    ['2026-09', 500, 650, 'achieved'],
  ]);
  assert.equal(s.rows[1].progressPct, 40);
  assert.deepEqual([s.pastCount, s.pastAchieved, s.pastPnl, s.pastTargetTotal], [2, 1, 1550, 2500]);
});

test('the current month turns achieved once the target is reached', () => {
  const s = summarizeTargets({ '2026-12': makeTarget('dollar', 100, 0) }, [t('2026-12-03', 120)], today);
  assert.equal(s.rows[0].status, 'achieved');
});

test('sanitizeTargets drops anything malformed', () => {
  const clean = sanitizeTargets({
    '2026-12': { amount: 500, type: 'dollar' },
    '2026-13': { amount: 1, type: 'dollar' },
    'bad': { amount: 5 },
    '2026-11': { amount: -3, type: 'dollar' },
    '2026-10': { amount: 10, type: 'percent', base: 20000 },
    '2026-09': 'nope',
  });
  assert.deepEqual(Object.keys(clean).sort(), ['2026-10', '2026-12']);
  assert.deepEqual(clean['2026-10'], { type: 'percent', amount: 10, base: 20000 });
  assert.deepEqual(sanitizeTargets(null), {});
  assert.deepEqual(sanitizeTargets([1, 2]), {});
});
