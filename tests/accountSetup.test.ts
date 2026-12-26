import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAccountSize, inferAccountSetupDone, DEFAULT_ACCOUNT_SIZE } from '../src/utils/accountSetup';

test('parseAccountSize understands what people type', () => {
  for (const [input, value] of [['25000', 25000], ['$25,000', 25000], ['10k', 10000], ['2.5K', 2500], ['1m', 1000000], [' 500.50 ', 500.5]] as const) {
    assert.deepEqual(parseAccountSize(input), { ok: true, value }, input);
  }
});

test('parseAccountSize rejects nonsense with a reason', () => {
  for (const bad of ['', '   ', 'abc', '0', '-5', '1e9', '12k5', '5000000000']) {
    const r = parseAccountSize(bad);
    assert.equal(r.ok, false, bad);
    assert.ok(!r.ok && r.error.length > 0);
  }
});

test('existing users are not asked to set up again', () => {
  assert.equal(inferAccountSetupDone({}), false);
  assert.equal(inferAccountSetupDone({ startingBalance: DEFAULT_ACCOUNT_SIZE, capitalTransactions: [] }), false);
  assert.equal(inferAccountSetupDone({ accountSetupDone: true }), true);
  assert.equal(inferAccountSetupDone({ startingBalance: 8000 }), true);
  assert.equal(inferAccountSetupDone({ startingBalance: DEFAULT_ACCOUNT_SIZE, capitalTransactions: [{}] }), true);
});
