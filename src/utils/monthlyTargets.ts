import { Trade } from '../types/trade';
import { realizedDate } from './dashboardMetrics';

export type TargetType = 'dollar' | 'percent';

/** One month's goal. For a percent goal `base` freezes the capital it was measured against, so the dollar amount never drifts. */
export interface MonthTarget {
  amount: number;
  type: TargetType;
  base?: number;
}

/** Keyed by month, "YYYY-MM". A month without a key has no target. */
export type MonthlyTargets = Record<string, MonthTarget>;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const pad = (n: number) => String(n).padStart(2, '0');

export const monthKeyOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function makeTarget(type: TargetType, amount: number, capitalBase: number): MonthTarget {
  return type === 'percent' ? { type, amount, base: capitalBase } : { type, amount };
}

export function targetInDollars(t: MonthTarget): number {
  if (t.type === 'percent') return t.base && t.base > 0 ? (t.amount * t.base) / 100 : 0;
  return t.amount;
}

/** Keeps only well-formed entries, so a damaged or hand-edited saved value can never crash the dashboard. */
export function sanitizeTargets(raw: unknown): MonthlyTargets {
  const out: MonthlyTargets = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw as Record<string, any>)) {
    if (!MONTH_RE.test(key) || !v || typeof v !== 'object') continue;
    const amount = Number(v.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const type: TargetType = v.type === 'percent' ? 'percent' : 'dollar';
    const base = Number(v.base);
    out[key] = type === 'percent' ? { type, amount, ...(Number.isFinite(base) && base > 0 ? { base } : {}) } : { type, amount };
  }
  return out;
}

/** Realized net P&L of the trades that closed in the month. */
export function monthStats(trades: Trade[], month: string) {
  let pnl = 0;
  let tradeCount = 0;
  let wins = 0;
  let losses = 0;
  for (const t of trades) {
    if (t.status !== 'closed' || !realizedDate(t).startsWith(month)) continue;
    pnl += t.netPnl || 0;
    tradeCount += 1;
    if (t.netPnl > 0) wins += 1;
    else if (t.netPnl < 0) losses += 1;
  }
  return { pnl: Number(pnl.toFixed(2)), tradeCount, wins, losses };
}

export type TargetStatus = 'achieved' | 'missed' | 'in_progress' | 'upcoming';

export interface TargetRow {
  month: string;
  target: MonthTarget;
  targetDollars: number;
  pnl: number;
  progressPct: number;
  status: TargetStatus;
  tradeCount: number;
  wins: number;
  losses: number;
}

export function summarizeTargets(targets: MonthlyTargets, trades: Trade[], today: Date = new Date()) {
  const current = monthKeyOf(today);
  const rows: TargetRow[] = Object.keys(targets)
    .sort()
    .reverse()
    .map((month) => {
      const target = targets[month];
      const targetDollars = targetInDollars(target);
      const s = monthStats(trades, month);
      const hit = targetDollars > 0 && s.pnl >= targetDollars;
      const status: TargetStatus = month > current ? 'upcoming' : month === current ? (hit ? 'achieved' : 'in_progress') : hit ? 'achieved' : 'missed';
      return {
        month,
        target,
        targetDollars,
        pnl: s.pnl,
        progressPct: targetDollars > 0 ? Number(((s.pnl / targetDollars) * 100).toFixed(1)) : 0,
        status,
        tradeCount: s.tradeCount,
        wins: s.wins,
        losses: s.losses,
      };
    });
  const past = rows.filter((r) => r.month < current);
  return {
    rows,
    pastCount: past.length,
    pastAchieved: past.filter((r) => r.status === 'achieved').length,
    pastPnl: Number(past.reduce((a, r) => a + r.pnl, 0).toFixed(2)),
    pastTargetTotal: Number(past.reduce((a, r) => a + r.targetDollars, 0).toFixed(2)),
  };
}

const LOCAL_KEY = 'tradepulse:monthlyTargets';

/** Browser copy of the targets, so they survive a reload even when no server or cloud account is available. */
export function loadLocalTargets(): MonthlyTargets {
  try {
    if (typeof localStorage === 'undefined') return {};
    return sanitizeTargets(JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'));
  } catch {
    return {};
  }
}

export function saveLocalTargets(targets: MonthlyTargets): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LOCAL_KEY, JSON.stringify(targets));
  } catch {
    /* storage full or blocked: the cloud/server copy still has it */
  }
}
