import React, { useState } from 'react';
import {
  X,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  History,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  DollarSign,
  TrendingUp,
  FileText,
  Trash2,
  Pencil,
} from 'lucide-react';
import { CapitalTransaction } from '../types/trade';
import { localDateString } from '../utils/dateHelpers';
import { transactionTime, signedFlow } from '../utils/capitalLedger';
import confetti from 'canvas-confetti';

const DEPOSIT_CATEGORIES: [string, string][] = [
  ['Simulated Account Top-Up', 'Simulated Account Top-Up'],
  ['New Capital Injection', 'New Capital Injection'],
  ['Prop Firm Account Reset', 'Prop Firm Challenge Reset'],
  ['Challenge Size Upgrade', 'Challenge Size Upgrade'],
  ['Personal Savings Deposit', 'Personal Savings Deposit'],
];
const WITHDRAW_CATEGORIES: [string, string][] = [
  ['Profit Taking / Simulated Payout', 'Profit Taking / Simulated Payout'],
  ['Prop Firm Profit Split', 'Prop Firm Profit Split (80/20)'],
  ['Risk Reduction Drawdown', 'Risk Reduction / Capital Preservation'],
  ['Personal Expense Withdrawal', 'Simulated Expense Withdrawal'],
];

interface DepositWithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBalance: number;
  /**
   * Adds the entry to the ledger. The equity curve steps by its amount on its date.
   * Return an error message to reject the change (the modal shows it and stays open).
   */
  onApplyAdjustment: (transaction: CapitalTransaction) => string | null | void;
  /** Replaces the entry with the same id. Return an error message to reject the change. */
  onEditTransaction?: (transaction: CapitalTransaction) => string | null | void;
  transactions: CapitalTransaction[];
  /** Removes the entry and its effect. Return an error message to reject the change. */
  onDeleteTransaction?: (transactionId: string) => string | null | void;
  /** Live account balance right after each ledger entry (read off the equity curve). */
  balanceAfterTransaction?: Record<string, number>;
  /**
   * Largest withdrawal that keeps the balance at or above zero from the given day (YYYY-MM-DD) onward.
   * `excludeId` leaves one entry out of the calculation (the entry being edited).
   */
  getWithdrawLimit?: (day: string, excludeId?: string) => number;
  /** The account's starting capital, shown with a link to change it. */
  accountSize?: number;
  onEditAccountSize?: () => void;
}

export const DepositWithdrawModal: React.FC<DepositWithdrawModalProps> = ({
  isOpen,
  onClose,
  currentBalance,
  onApplyAdjustment,
  onEditTransaction,
  transactions = [],
  onDeleteTransaction,
  balanceAfterTransaction,
  getWithdrawLimit,
  accountSize,
  onEditAccountSize,
}) => {
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');
  const [amountStr, setAmountStr] = useState<string>('5000');
  const [memoCategory, setMemoCategory] = useState<string>('Simulated Account Top-Up');
  const [customMemo, setCustomMemo] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState<string>(() => localDateString());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  if (!isOpen) return null;

  const editingTx = editingId ? transactions.find((t) => t.id === editingId) : undefined;

  const today = localDateString();
  const parsedAmount = Math.abs(parseFloat(amountStr) || 0);
  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr <= today;
  const isBackdated = isValidDate && dateStr < today;
  // The most that can be withdrawn on the chosen day without the balance going negative at any later point.
  const withdrawLimit = isValidDate
    ? getWithdrawLimit
      ? getWithdrawLimit(dateStr, editingTx?.id)
      : currentBalance
    : currentBalance;
  // While editing, the preview starts from the balance without the entry being replaced.
  const baseBalance = editingTx ? Number((currentBalance - signedFlow(editingTx)).toFixed(2)) : currentBalance;

  const calculateNewBalance = (): number => {
    if (activeTab === 'deposit') {
      return Number((baseBalance + parsedAmount).toFixed(2));
    }
    return Number((baseBalance - parsedAmount).toFixed(2));
  };

  const newBalance = calculateNewBalance();
  const isWithdrawalValid = activeTab !== 'withdraw' || (parsedAmount > 0 && parsedAmount <= withdrawLimit);

  const depositPresets = [500, 1000, 2500, 5000, 10000, 25000];
  const withdrawPresets = [500, 1000, 2500, 5000, 10000];

  const resetForm = () => {
    setEditingId(null);
    setAmountStr('5000');
    setCustomMemo('');
    setMemoCategory(DEPOSIT_CATEGORIES[0][0]);
    setDateStr(localDateString());
    setErrorMsg(null);
  };

  const handleClose = () => {
    resetForm();
    setLedgerError(null);
    onClose();
  };

  const startEdit = (tx: CapitalTransaction) => {
    const categories = tx.type === 'deposit' ? DEPOSIT_CATEGORIES : WITHDRAW_CATEGORIES;
    const isCategory = categories.some(([value]) => value === tx.note);
    setEditingId(tx.id);
    setActiveTab(tx.type === 'deposit' ? 'deposit' : 'withdraw');
    setAmountStr(String(tx.amount));
    setDateStr(localDateString(new Date(tx.date)));
    setMemoCategory(isCategory && tx.note ? tx.note : categories[0][0]);
    setCustomMemo(isCategory ? '' : tx.note || '');
    setErrorMsg(null);
    setLedgerError(null);
  };

  const cancelEdit = () => {
    resetForm();
    setActiveTab('history');
  };

  const handleDelete = (txId: string) => {
    setLedgerError(null);
    const error = onDeleteTransaction?.(txId);
    if (error) {
      setLedgerError(error);
      return;
    }
    if (txId === editingId) resetForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter a valid amount greater than $0.');
      return;
    }

    if (!isValidDate) {
      setErrorMsg('Please choose a valid date that is not in the future.');
      return;
    }

    if (activeTab === 'withdraw' && parsedAmount > withdrawLimit) {
      setErrorMsg(
        isBackdated
          ? `On ${dateStr} the most you can withdraw is $${withdrawLimit.toLocaleString()} without the balance going below $0 on or after that date.`
          : `Withdrawal amount cannot exceed current simulated balance ($${withdrawLimit.toLocaleString()}).`
      );
      return;
    }

    // Today: stamp the real time so it sorts correctly against today's trades.
    // An earlier day: start of that day, so every trade from that day on follows the cash flow.
    // Editing without changing the day keeps the original timestamp, so its place among that day's trades holds.
    const keepsOriginalTime = !!editingTx && localDateString(new Date(editingTx.date)) === dateStr;
    const occurredAt = keepsOriginalTime
      ? new Date(editingTx!.date)
      : isBackdated
        ? new Date(`${dateStr}T00:00:00`)
        : new Date();

    if (editingTx) {
      const updated: CapitalTransaction = {
        ...editingTx,
        date: occurredAt.toISOString(),
        type: activeTab === 'deposit' ? 'deposit' : 'withdrawal',
        amount: parsedAmount,
        note: customMemo.trim() || memoCategory,
        ledger: true,
      };
      const error = onEditTransaction?.(updated);
      if (error) {
        setErrorMsg(error);
        return;
      }
      resetForm();
      setActiveTab('history');
      return;
    }

    const transaction: CapitalTransaction = {
      id: `cap_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      date: occurredAt.toISOString(),
      type: activeTab === 'deposit' ? 'deposit' : 'withdrawal',
      amount: parsedAmount,
      note: customMemo.trim() || memoCategory,
      balanceBefore: currentBalance,
      balanceAfter: newBalance,
      ledger: true,
    };

    const addError = onApplyAdjustment(transaction);
    if (addError) {
      setErrorMsg(addError);
      return;
    }
    setDateStr(localDateString());

    // Trigger subtle celebratory confetti on deposit
    if (activeTab === 'deposit') {
      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#16a34a', '#4f46e5', '#22d3ee'],
        });
      } catch {}
    }

    handleClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-surface-alt border border-line w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between bg-surface">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-brand-solid to-accent flex items-center justify-center text-white shadow-xs">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink flex items-center gap-2">
                <span>Simulated Paper Capital</span>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-sunken text-brand font-semibold border border-line-brand">
                  Virtual Funds
                </span>
              </h2>
              <p className="text-[11px] text-faint">
                Adjust practice capital, record paper profit withdrawals, or reset challenge balance
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-xl text-faint hover:text-ink hover:bg-sunken flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Balance Ribbon */}
        <div className="bg-sunken border-b border-line px-5 py-3 flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono text-faint uppercase tracking-wider block">
              Account Balance
            </span>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-ink">
              ${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {accountSize !== undefined && onEditAccountSize && (
              <div className="text-[11px] text-muted">
                Account size (starting capital): <span className="font-mono font-semibold text-ink-soft">${accountSize.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>{' '}
                <button type="button" onClick={onEditAccountSize} className="text-brand font-semibold hover:underline cursor-pointer">
                  Change
                </button>
              </div>
            )}
          </div>
          <div className="text-right">
            <span className="text-[10px] font-mono text-faint uppercase tracking-wider block">
              Ledger Records
            </span>
            <span className="font-mono text-xs font-bold text-brand">
              {transactions.length} Transactions
            </span>
          </div>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-5 pt-3 pb-2 bg-surface border-b border-line-soft">
          <div className="grid grid-cols-3 gap-1 bg-sunken-strong p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('deposit');
                setErrorMsg(null);
                setMemoCategory(DEPOSIT_CATEGORIES[0][0]);
              }}
              className={`py-1.5 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'deposit'
                  ? 'bg-surface text-profit shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Deposit</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('withdraw');
                setErrorMsg(null);
                setMemoCategory(WITHDRAW_CATEGORIES[0][0]);
              }}
              className={`py-1.5 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'withdraw'
                  ? 'bg-surface text-loss shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Withdraw</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1.5 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-surface text-brand shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Ledger ({transactions.length})</span>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'history' ? (
            /* History / Ledger View */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-faint">
                <span className="font-semibold">Simulated Capital Adjustments</span>
                <span className="font-mono text-[11px]">{transactions.length} total entries</span>
              </div>

              {ledgerError && (
                <div className="p-2.5 rounded-lg bg-loss-bg border border-loss-line text-xs text-loss flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-loss shrink-0" />
                  <span>{ledgerError}</span>
                </div>
              )}

              {transactions.length === 0 ? (
                <div className="text-center py-10 bg-surface border border-line rounded-xl p-6 space-y-2">
                  <Wallet className="w-8 h-8 text-faint mx-auto" />
                  <p className="text-xs font-medium text-ink">No capital adjustments recorded yet</p>
                  <p className="text-[11px] text-faint">
                    Simulated deposits or profit withdrawals will appear here with timestamps and memos.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {[...transactions]
                    .sort((a, b) => transactionTime(b) - transactionTime(a))
                    .map((tx) => {
                    const isDep = tx.type === 'deposit';
                    return (
                      <div
                        key={tx.id}
                        className="bg-surface border border-line rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs hover:border-line-brand transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isDep ? 'bg-profit-bg text-profit' : 'bg-loss-bg text-loss'
                            }`}
                          >
                            {isDep ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="truncate">
                            <div className="text-xs font-bold text-ink truncate">
                              {tx.note || (isDep ? 'Deposit' : 'Withdrawal')}
                            </div>
                            <div className="text-[10px] text-faint font-mono">
                              {new Date(tx.date).toLocaleDateString()} · {new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-xs font-extrabold font-mono ${
                              isDep ? 'text-profit' : 'text-loss'
                            }`}
                          >
                            {isDep ? '+' : '-'}${tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-faint font-mono">
                            Bal: ${(balanceAfterTransaction?.[tx.id] ?? tx.balanceAfter).toLocaleString('en-US', { minimumFractionDigits: 0 })}
                          </div>
                        </div>

                        {onEditTransaction && (
                          <button
                            onClick={() => startEdit(tx)}
                            className="p-1 text-faint hover:text-brand transition cursor-pointer"
                            title="Edit amount, date or note"
                            aria-label="Edit transaction"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {onDeleteTransaction && (
                          <button
                            onClick={() => handleDelete(tx.id)}
                            className="p-1 text-faint hover:text-rose-600 transition cursor-pointer"
                            title="Remove transaction and undo its effect on the balance and chart"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Deposit or Withdraw Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              {editingTx && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-sunken border border-line-brand text-xs">
                  <span className="text-ink-soft flex items-center gap-1.5 min-w-0">
                    <Pencil className="w-3.5 h-3.5 text-brand shrink-0" />
                    <span className="truncate">
                      Editing {editingTx.type} from {new Date(editingTx.date).toLocaleDateString()}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="font-bold text-brand hover:underline cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Amount Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-ink-soft flex items-center justify-between">
                  <span>
                    {activeTab === 'deposit' ? 'Deposit Amount' : 'Withdrawal Amount'}
                  </span>
                  <span className="text-[10px] text-faint font-normal font-mono">
                    USD Simulated
                  </span>
                </label>

                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-bold text-brand font-mono">
                    $
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="5000"
                    autoFocus
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-surface border border-line-brand focus:border-brand focus:ring-1 focus:ring-brand text-base font-bold font-mono text-ink outline-hidden"
                  />
                </div>
              </div>

              {/* Quick Presets */}
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono font-bold text-faint block">
                  Quick Amount Presets
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  {(activeTab === 'deposit' ? depositPresets : withdrawPresets).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountStr(String(preset))}
                      className={`py-1 rounded-lg text-xs font-mono font-bold transition cursor-pointer border ${
                        parseFloat(amountStr) === preset
                          ? 'bg-brand-solid text-white border-brand'
                          : 'bg-surface hover:bg-sunken text-ink-soft border-line-brand'
                      }`}
                    >
                      {activeTab === 'deposit' ? '+' : '-'}${preset >= 1000 ? `${preset / 1000}k` : preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date the cash moved: the equity curve steps on this day */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-ink-soft flex items-center justify-between">
                  <span>Date</span>
                  <span className="text-[10px] text-faint font-normal">The chart steps on this day</span>
                </label>
                <input
                  type="date"
                  value={dateStr}
                  max={today}
                  onChange={(e) => {
                    setDateStr(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-line-brand focus:border-brand text-xs font-mono text-ink outline-hidden"
                />
              </div>

              {/* Reason / Category */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-ink-soft">
                  Category / Reason
                </label>
                <select
                  value={memoCategory}
                  onChange={(e) => setMemoCategory(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-surface border border-line-brand focus:border-brand text-xs font-medium text-ink outline-hidden"
                >
                  {(activeTab === 'deposit' ? DEPOSIT_CATEGORIES : WITHDRAW_CATEGORIES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Custom Memo */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-ink-soft flex items-center justify-between">
                  <span>Memo Notes (Optional)</span>
                  <span className="text-[10px] text-faint font-normal">e.g. Phase 2 funded pass payout</span>
                </label>
                <input
                  type="text"
                  value={customMemo}
                  onChange={(e) => setCustomMemo(e.target.value)}
                  placeholder="Optional journal memo..."
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-line-brand focus:border-brand text-xs text-ink outline-hidden placeholder:text-faint"
                />
              </div>

              {/* Live Preview Card */}
              <div className="p-3.5 bg-gradient-to-br from-canvas to-sunken border border-line-brand rounded-xl space-y-2">
                <span className="text-[10px] font-mono uppercase font-bold text-brand block">
                  Capital Balance Projection
                </span>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">{editingTx ? 'Balance without this entry:' : 'Current Balance:'}</span>
                  <span className="font-mono font-medium text-ink">
                    ${baseBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">
                    {activeTab === 'deposit' ? 'Simulated Deposit:' : 'Simulated Withdrawal:'}
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      activeTab === 'deposit' ? 'text-profit' : 'text-loss'
                    }`}
                  >
                    {activeTab === 'deposit' ? '+' : '-'}${parsedAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="pt-2 border-t border-line-brand flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">New Balance:</span>
                  <span className="text-base font-extrabold font-mono text-brand">
                    ${newBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-loss-bg border border-loss-line text-xs text-loss flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-loss shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={!isWithdrawalValid || parsedAmount <= 0}
                className={`w-full py-2.5 rounded-xl text-white text-xs font-bold transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  activeTab === 'deposit'
                    ? 'bg-profit-solid hover:bg-profit-solid'
                    : 'bg-loss-solid hover:bg-[#a8071a]'
                }`}
              >
                {activeTab === 'deposit' ? (
                  <>
                    <ArrowDownLeft className="w-4 h-4" />
                    <span>{editingTx ? 'Save Changes' : 'Confirm Simulated Deposit'} (+${parsedAmount.toLocaleString()})</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4" />
                    <span>{editingTx ? 'Save Changes' : 'Confirm Simulated Withdrawal'} (-${parsedAmount.toLocaleString()})</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
