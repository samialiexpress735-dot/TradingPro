/** The account size every new install used to start with, before there was a setup step. */
export const DEFAULT_ACCOUNT_SIZE = 25000;
export const ACCOUNT_SIZE_PRESETS = [1000, 5000, 10000, 25000, 50000, 100000];
const MAX_ACCOUNT_SIZE = 1_000_000_000;

export type AccountSizeResult = { ok: true; value: number } | { ok: false; error: string };

/** Reads what the user typed ("25,000", "$10k", "2.5m") into a number, or says what is wrong. */
export function parseAccountSize(input: string): AccountSizeResult {
  const raw = String(input ?? '').trim().toLowerCase().replace(/[$,\s]/g, '');
  if (!raw) return { ok: false, error: 'Enter your account size.' };
  const m = raw.match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!m) return { ok: false, error: 'Use numbers only, for example 10000 or 10k.' };
  const value = Number((parseFloat(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1)).toFixed(2));
  if (!(value > 0)) return { ok: false, error: 'Account size must be more than 0.' };
  if (value > MAX_ACCOUNT_SIZE) return { ok: false, error: 'That is larger than the app supports.' };
  return { ok: true, value };
}

/**
 * Has this person already set up their account? Yes if they said so, or if the saved data shows they have
 * already customised the balance or used the deposit/withdraw ledger (so existing users are never nagged).
 */
export function inferAccountSetupDone(s: { accountSetupDone?: boolean | null; startingBalance?: number | null; capitalTransactions?: unknown[] | null }): boolean {
  if (s.accountSetupDone === true) return true;
  if (s.startingBalance !== undefined && s.startingBalance !== null && s.startingBalance !== DEFAULT_ACCOUNT_SIZE) return true;
  return Array.isArray(s.capitalTransactions) && s.capitalTransactions.length > 0;
}

const LOCAL_KEY = 'tradepulse:accountSetupDone';

/** Browser copy of "setup is done", so a failed settings load can never bring the setup screen back for someone who finished it. */
export function readLocalSetupDone(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LOCAL_KEY) === '1';
  } catch {
    return false;
  }
}
export function writeLocalSetupDone(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LOCAL_KEY, '1');
  } catch {
    /* ignore */
  }
}
