import { CapitalTransaction } from '../types/trade';

/**
 * Deposits and withdrawals are a ledger on top of `startingBalance`:
 *
 *   account balance = startingBalance + net cash flow + realized trading P&L
 *
 * `startingBalance` is only the capital the account began with. It is never rewritten by a deposit or
 * withdrawal, so removing a transaction removes its effect everywhere (balance, curve, returns).
 */

export function signedFlow(tx: Pick<CapitalTransaction, 'type' | 'amount'>): number {
  const amount = Number(tx.amount);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return tx.type === 'deposit' ? amount : -amount;
}

export function netCashFlow(transactions: CapitalTransaction[] | undefined | null): number {
  if (!transactions || transactions.length === 0) return 0;
  return Number(transactions.reduce((sum, tx) => sum + signedFlow(tx), 0).toFixed(2));
}

/** Millisecond timestamp of a transaction; an unreadable date sorts first rather than vanishing. */
export function transactionTime(tx: Pick<CapitalTransaction, 'date'>): number {
  const ms = new Date(tx.date).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export interface LedgerMigration {
  startingBalance: number;
  transactions: CapitalTransaction[];
  migrated: boolean;
}

/**
 * One-time migration of data saved by the old model.
 *
 * The old model added every deposit/withdrawal straight into `startingBalance`, so for entries without
 * the `ledger` flag the balance already contains them. Subtracting their net amount recovers the capital
 * the account really started with, and flagging them makes the ledger apply them on their own dates
 * instead. The result is the same balance as before, but the history is now correct.
 *
 * Entries that were deleted under the old model could never be reversed (that was the bug) and stay part
 * of the starting capital.
 */
export function migrateLegacyCapital(
  startingBalance: number,
  transactions: CapitalTransaction[] | undefined | null
): LedgerMigration {
  const txs = Array.isArray(transactions) ? transactions : [];
  const legacy = txs.filter((tx) => !tx.ledger);
  if (legacy.length === 0) {
    return { startingBalance, transactions: txs, migrated: false };
  }
  const legacyNet = netCashFlow(legacy);
  return {
    startingBalance: Number((startingBalance - legacyNet).toFixed(2)),
    transactions: txs.map((tx) => (tx.ledger ? tx : { ...tx, ledger: true })),
    migrated: true,
  };
}
