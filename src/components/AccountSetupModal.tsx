import React, { useEffect, useRef, useState } from 'react';
import { Wallet, X, Info } from 'lucide-react';
import { ACCOUNT_SIZE_PRESETS, DEFAULT_ACCOUNT_SIZE, parseAccountSize } from '../utils/accountSetup';

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  open: boolean;
  /** 'first-run' cannot be dismissed without choosing; 'edit' is opened later from Deposit / Withdraw. */
  mode: 'first-run' | 'edit';
  currentSize: number;
  /** Realized P&L and net deposits, to show what the balance will be. */
  realizedPnl: number;
  cashFlowTotal: number;
  tradeCount: number;
  onSave: (size: number) => string | null | void;
  onClose: () => void;
}

export const AccountSetupModal: React.FC<Props> = ({ open, mode, currentSize, realizedPnl, cashFlowTotal, tradeCount, onSave, onClose }) => {
  const [text, setText] = useState(mode === 'edit' ? String(currentSize) : '');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(mode === 'edit' ? String(currentSize) : '');
    setError(null);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, mode, currentSize]);

  useEffect(() => {
    if (!open || mode !== 'edit') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, onClose]);

  if (!open) return null;

  const parsed = parseAccountSize(text);
  const preview = parsed.ok ? Number((parsed.value + cashFlowTotal + realizedPnl).toFixed(2)) : null;

  const submit = (size: number) => {
    const err = onSave(size);
    if (err) setError(err);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={mode === 'edit' ? onClose : undefined}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-setup-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-lg max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sunken text-brand rounded-xl border border-line-brand">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 id="account-setup-title" className="text-base font-bold text-ink">
                {mode === 'first-run' ? 'Set up your account' : 'Account size'}
              </h2>
              <p className="text-xs text-muted mt-0.5">How much money is in your trading account?</p>
            </div>
          </div>
          {mode === 'edit' && (
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-sunken cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form
          className="px-5 py-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!parsed.ok) return setError(parsed.error);
            submit(parsed.value);
          }}
        >
          <div>
            <label htmlFor="account-size" className="text-xs font-semibold text-ink-soft">
              Account size (starting capital)
            </label>
            <div className="mt-1.5 relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted font-mono">$</span>
              <input
                id="account-size"
                ref={inputRef}
                inputMode="decimal"
                autoComplete="off"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. 10000 or 10k"
                className="w-full h-12 pl-7 pr-3 bg-surface-alt border border-line-strong rounded-xl text-lg font-mono font-bold text-ink"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ACCOUNT_SIZE_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setText(String(p));
                    setError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold cursor-pointer transition ${
                    parsed.ok && parsed.value === p ? 'bg-brand-solid text-white border-brand-solid' : 'bg-surface text-ink-soft border-line hover:bg-sunken'
                  }`}
                >
                  ${p.toLocaleString()}
                </button>
              ))}
            </div>
            {error && (
              <p role="alert" className="mt-2 text-xs text-loss font-semibold">
                {error}
              </p>
            )}
          </div>

          <div className="p-3 bg-surface-alt border border-line-soft rounded-xl flex gap-2.5 text-xs text-muted">
            <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>
                This is the capital you <strong className="text-ink-soft">started with</strong>. It is not a deposit. It is the base for your % return, percent
                targets, position sizing and equity curve.
              </p>
              <p>
                Money you add or take out later goes in <strong className="text-ink-soft">Deposit / Withdraw</strong>. It changes your balance, not your trading performance.
              </p>
              {tradeCount > 0 && (
                <p>
                  Your {tradeCount} trade{tradeCount === 1 ? '' : 's'} are added on top ({realizedPnl >= 0 ? '+' : '-'}
                  {money(Math.abs(realizedPnl))} realized).
                </p>
              )}
            </div>
          </div>

          {preview !== null && (
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-muted">Your balance will be</span>
              <span className="font-mono font-bold text-ink text-sm">{money(preview)}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
            {mode === 'first-run' ? (
              <button
                type="button"
                onClick={() => submit(DEFAULT_ACCOUNT_SIZE)}
                className="px-4 py-2.5 text-xs font-semibold text-muted hover:text-ink border border-line rounded-xl hover:bg-sunken transition cursor-pointer"
              >
                Just trying it: use a ${DEFAULT_ACCOUNT_SIZE.toLocaleString()} demo account
              </button>
            ) : (
              <button type="button" onClick={onClose} className="px-4 py-2.5 text-xs font-semibold text-muted hover:text-ink border border-line rounded-xl hover:bg-sunken transition cursor-pointer">
                Cancel
              </button>
            )}
            <button type="submit" className="flex-1 px-4 py-2.5 bg-brand-solid hover:bg-brand-solid-hover text-white text-sm font-bold rounded-xl transition cursor-pointer">
              {mode === 'first-run' ? 'Start journaling' : 'Save account size'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
