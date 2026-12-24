import { Trade, AssetClass, TradeDirection } from '../types/trade';
import { classifyOutcome } from './calculations';
import { BinanceCsvResult, BinanceTimezone, detectBinanceFormat, parseBinanceExport } from './binanceCsv';
import { parseCsv } from './csvCore';
import { Fill, pairFills } from './executionPairing';
import { pairedToTrade } from './tradeFactory';
import { buildDuplicateChecker } from './tradeDedupe';
import { SAMPLE_BINANCE_FUTURES_CSV, SAMPLE_BINANCE_SPOT_CSV } from './binanceParser';

export interface ColumnMapping {
  dateCol: string;
  timeCol?: string;
  symbolCol: string;
  directionCol?: string;
  entryPriceCol: string;
  exitPriceCol?: string;
  quantityCol: string;
  netPnlCol?: string;
  feesCol?: string;
  strategyCol?: string;
  notesCol?: string;
}

export type DetectedPlatform = 'generic' | 'thinkorswim' | 'ibkr' | 'tradingview' | 'metatrader' | 'ninjatrader' | 'binance' | 'unknown';
export type SampleBroker = 'generic' | 'tos' | 'ibkr' | 'tradingview' | 'binance_spot' | 'binance_futures';

export interface ParsedCsvResult {
  detectedPlatform: DetectedPlatform;
  headers: string[];
  rawRows: Record<string, string>[];
  trades: Trade[];
  warnings: string[];
  duplicatesCount: number;
  /** Set when the file can't be imported, with what to do about it. */
  error?: string;
  /** Human-readable export type (Binance only), e.g. "Binance USDⓈ-M Futures - Trade History". */
  formatLabel?: string;
  /** Full Binance result (fill count, summary...) when the file is a Binance export. */
  binance?: BinanceCsvResult;
}

export interface ParseOptions {
  binanceTimezone?: BinanceTimezone;
  /** Original file name. Newer Binance exports state their time zone in it, e.g. "...(UTC+3)-part1-of1.csv". */
  fileName?: string;
}

// ---------------------------------------------------------------------------------------------- raw CSV

// Parses raw CSV text respecting quotes and commas
export function parseRawCsvText(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { headers: [], rows: [] };
  }

  const splitLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  // Find the header line (first line that has recognizable words)
  let headerIndex = 0;
  for (let i = 0; i < Math.min(10, lines.length); i++) {
    const cleanLower = splitLine(lines[i]).map((c) => c.toLowerCase());
    if (
      cleanLower.some((c) =>
        ['symbol', 'ticker', 'instrument', 'item', 'date', 'exec time', 'open time', 'price', 'entry price', 'p/l', 'profit', 'netpnl'].some((k) =>
          c.includes(k)
        )
      )
    ) {
      headerIndex = i;
      break;
    }
  }

  const headers = splitLine(lines[headerIndex]).map((h, i) => h.replace(/^["']|["']$/g, '').trim() || `Column_${i + 1}`);

  const rows: Record<string, string>[] = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    if (cols.length === 0 || cols.every((c) => c === '')) continue;
    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = (cols[idx] || '').replace(/^["']|["']$/g, '').trim();
    });
    rows.push(rowObj);
  }
  return { headers, rows };
}

// Auto-detect broker format based on headers (Binance is detected separately, see looksLikeBinance)
export function detectBrokerPlatform(headers: string[]): Exclude<DetectedPlatform, 'binance'> {
  const lower = headers.map((h) => h.toLowerCase());
  const has = (keyword: string) => lower.some((h) => h.includes(keyword.toLowerCase()));

  if (has('exec time') && has('spread') && has('pos effect')) return 'thinkorswim';
  if (has('datagroup') || (has('t. price') && has('realized p/l')) || has('datadiscriminator')) return 'ibkr';
  if (has('trade #') && (has('cum. profit') || has('run-up'))) return 'tradingview';
  if (has('ticket') && has('open time') && (has('s / l') || has('swap'))) return 'metatrader';
  if (has('market pos.') && has('entry time') && has('exit time')) return 'ninjatrader';
  if (has('symbol') && (has('netpnl') || has('entryprice') || has('direction'))) return 'generic';
  return 'unknown';
}

function looksLikeBinance(csvText: string): boolean {
  const rows = parseCsv(csvText);
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    if (detectBinanceFormat(rows[i]) !== 'unknown') return true;
  }
  return false;
}

/** Binance names new-format exports e.g. "...202612202322(UTC+3)-part1-of1.csv"; their times are in that zone. */
export function detectFileUtcOffset(fileName?: string): number | null {
  if (!fileName) return null;
  const m = fileName.match(/UTC\s*([+-]\d{1,2})(?::?(\d{2}))?/i);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  return h + (m[1].startsWith('-') ? -min : min) / 60;
}

// ---------------------------------------------------------------------------------------------- dates & numbers

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function ymd(y: number, m: number, d: number): string {
  if (!(y >= 1970 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Convert a date string to YYYY-MM-DD without any timezone shift.
 * Returns '' when the text isn't a recognizable date (never "today": that silently invents data).
 */
export function normalizeDate(raw: string): string {
  if (!raw) return '';
  const s = String(raw).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); // 2026-10-24, 2026.10.24, 2026-10-24T09:30:00Z
  if (m) return ymd(+m[1], +m[2], +m[3]);

  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/); // 10/24/26, 10/24/2026, 24/10/2026
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    // US order (month first) unless the first number can only be a day
    return a > 12 && b <= 12 ? ymd(y, b, a) : ymd(y, a, b);
  }

  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})[ -](\d{4})/); // 5-Nov-2026, 5 Nov 2026
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    return mi >= 0 ? ymd(+m[3], mi + 1, +m[1]) : '';
  }

  m = s.match(/^([A-Za-z]{3,9}) (\d{1,2}) (\d{4})/); // Nov 5, 2026
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return mi >= 0 ? ymd(+m[3], mi + 1, +m[2]) : '';
  }
  return '';
}

// Convert time to HH:MM
export function normalizeTime(timeStr: string): string {
  if (!timeStr) return '09:30';
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '09:30';
}

// Clean number
export function cleanNum(val: string | number | undefined, fallback = 0): number {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const cleaned = String(val).replace(/[$€£,\s]/g, '').replace(/[()]/g, '');
  const num = parseFloat(cleaned);
  if (isNaN(num)) return fallback;
  // Parentheses mean negative, e.g. (150.00) => -150.00
  if (String(val).includes('(') && String(val).includes(')')) return -Math.abs(num);
  return num;
}

/** Wall-clock timestamp in the broker's own zone, read as if it were UTC (consistent; used with timezone:'utc'). */
function parseWallClock(raw: string): number | null {
  const date = normalizeDate(raw);
  if (!date) return null;
  const t = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const [y, mo, d] = date.split('-').map(Number);
  return Date.UTC(y, mo - 1, d, t ? +t[1] : 0, t ? +t[2] : 0, t && t[3] ? +t[3] : 0);
}

// ---------------------------------------------------------------------------------------------- asset class

const FOREX_CCY = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'NZD', 'CAD', 'SEK', 'NOK', 'MXN', 'ZAR', 'SGD', 'HKD', 'TRY', 'PLN']);
const CRYPTO_QUOTES = /(USDT|USDC|BUSD|FDUSD|TUSD|USDP)$/;
const CRYPTO_BASES = new Set(['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'BNB', 'LTC', 'DOT', 'AVAX', 'LINK', 'MATIC']);
const FUTURES_ROOTS =
  'MES|MNQ|MYM|M2K|MCL|MGC|ES|NQ|YM|RTY|CL|NG|GC|SI|HG|ZB|ZN|ZF|ZT|ZC|ZS|ZW|6E|6B|6J|6A|6C|6S|BTC|ETH|RB|HO|PL|PA|LE|HE';
const FUTURES_RE = new RegExp(`^/?(?:${FUTURES_ROOTS})(?:[FGHJKMNQUVXZ]\\d{1,2})?$`);

/** Best-effort asset class from a ticker. Conservative: "ES"/"CL" inside a stock ticker are not futures. */
export function inferAssetClass(symbol: string): AssetClass {
  const s = symbol.toUpperCase().replace(/\.P$/, '').replace(/[\s_-]/g, '');
  if (/^[A-Z]{1,6}\d{6}[CP]\d{8}$/.test(s)) return 'options';
  if (CRYPTO_QUOTES.test(s)) return 'crypto';
  const pair = s.replace('/', '');
  if (/^[A-Z]{6}$/.test(pair)) {
    const a = pair.slice(0, 3);
    const b = pair.slice(3);
    if (FOREX_CCY.has(a) && FOREX_CCY.has(b)) return 'forex';
    if (CRYPTO_BASES.has(a) && b === 'USD') return 'crypto';
  }
  if (FUTURES_RE.test(s)) return 'futures';
  return 'stocks';
}

// ---------------------------------------------------------------------------------------------- trade construction

interface ImportedTrade {
  id: string;
  date: string;
  time: string;
  exitDate?: string;
  exitTime?: string;
  symbol: string;
  assetClass: AssetClass;
  direction: TradeDirection;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  fees: number;
  netPnl: number;
  strategy: string;
  notes: string;
}

/** Build a Trade from imported data WITHOUT inventing journal fields: stop/target = entry (none recorded), no R:R, no mistake tag. */
function makeTrade(r: ImportedTrade): Trade {
  const netPnl = Number(r.netPnl.toFixed(2));
  const invested = r.entryPrice * r.quantity;
  return {
    id: r.id,
    date: r.date,
    time: r.time,
    exitDate: r.exitDate ?? r.date,
    exitTime: r.exitTime ?? r.time,
    symbol: r.symbol,
    assetClass: r.assetClass,
    direction: r.direction,
    status: 'closed',
    outcome: classifyOutcome(netPnl),
    entryPrice: r.entryPrice,
    exitPrice: r.exitPrice,
    quantity: r.quantity,
    stopLoss: r.entryPrice,
    takeProfit: r.entryPrice,
    fees: r.fees,
    grossPnl: Number((netPnl + r.fees).toFixed(2)),
    netPnl,
    roi: invested > 0 ? Number(((netPnl / invested) * 100).toFixed(2)) : 0,
    plannedRR: 0,
    realizedRR: 0,
    strategy: r.strategy,
    rating: 3,
    emotion: 'Disciplined',
    reviewed: false,
    notes: r.notes,
  };
}

const ASSET_CLASSES: AssetClass[] = ['stocks', 'crypto', 'forex', 'futures', 'options'];

function finish(
  platform: DetectedPlatform,
  headers: string[],
  rawRows: Record<string, string>[],
  trades: Trade[],
  warnings: string[],
  existing: Trade[]
): ParsedCsvResult {
  const isDup = buildDuplicateChecker(existing);
  return { detectedPlatform: platform, headers, rawRows, trades, warnings, duplicatesCount: trades.filter((t) => isDup(t)).length };
}

// ---------------------------------------------------------------------------------------------- main entry

/**
 * Parse a broker CSV. Binance exports are detected automatically and handed to the fill-pairing engine;
 * ThinkorSwim executions and TradingView entry/exit rows are paired; everything else is one closed trade per row.
 * Rows that can't be read are skipped with a warning; values are never invented.
 */
export function parseBrokerCsv(
  csvText: string,
  existingTrades: Trade[],
  customMapping?: Partial<ColumnMapping>,
  options: ParseOptions = {}
): ParsedCsvResult {
  // ---- Binance -------------------------------------------------------------------------------------------
  if (!customMapping || Object.keys(customMapping).length === 0) {
    if (looksLikeBinance(csvText)) {
      const b = parseBinanceExport(csvText, {
        timezone: options.binanceTimezone ?? 'local',
        sourceUtcOffsetHours: detectFileUtcOffset(options.fileName) ?? undefined,
      });
      const isDup = buildDuplicateChecker(existingTrades);
      return {
        detectedPlatform: 'binance',
        headers: [],
        rawRows: [],
        trades: b.trades,
        warnings: b.warnings,
        duplicatesCount: b.trades.filter((t) => isDup(t)).length,
        error: b.error,
        formatLabel: b.formatLabel,
        binance: b,
      };
    }
  }

  const { headers, rows } = parseRawCsvText(csvText);
  const platform = detectBrokerPlatform(headers);
  const warnings: string[] = [];

  if (platform === 'thinkorswim' && !customMapping) return parseThinkorswim(headers, rows, existingTrades);
  if (platform === 'tradingview' && !customMapping) return parseTradingView(headers, rows, existingTrades);

  // ---- one closed trade per row (generic, IBKR, MetaTrader, NinjaTrader, custom mapping) -------------------
  const findCol = (candidates: string[]): string | undefined => {
    for (const cand of candidates) {
      const match = headers.find((h) => h.toLowerCase() === cand.toLowerCase() || h.toLowerCase().includes(cand.toLowerCase()));
      if (match) return match;
    }
    return undefined;
  };

  const colDate = customMapping?.dateCol || findCol(['date', 'exit date', 'open time', 'exec time', 'time', 'entry time']) || headers[0];
  const colTime = customMapping?.timeCol || findCol(['time', 'exec time', 'open time']);
  const colSymbol = customMapping?.symbolCol || findCol(['symbol', 'ticker', 'instrument', 'item', 'contract']) || headers[1];
  const colDirection = customMapping?.directionCol || findCol(['direction', 'side', 'type', 'market pos.', 'action']);
  const colEntryPrice = customMapping?.entryPriceCol || findCol(['entryprice', 'entry price', 'open price', 't. price', 'price', 'exec price']);
  const colExitPrice = customMapping?.exitPriceCol || findCol(['exitprice', 'exit price', 'close price', 'c. price']);
  const colQuantity = customMapping?.quantityCol || findCol(['quantity', 'qty', 'contracts', 'shares', 'size', 'pos']);
  const colPnl = customMapping?.netPnlCol || findCol(['netpnl', 'profit', 'realized p/l', 'net p/l', 'pnl', 'p/l', 'proceeds']);
  const colFees = customMapping?.feesCol || findCol(['fees', 'comm/fee', 'commission', 'comm']);
  const colStrategy = customMapping?.strategyCol || findCol(['strategy', 'setup', 'system']);
  const colNotes = customMapping?.notesCol || findCol(['notes', 'comment', 'description']);
  const colAsset = findCol(['assetclass', 'asset class']);

  const parsed: Trade[] = [];
  const skipReasons = new Map<string, number>();
  let skipped = 0;
  const skip = (why: string) => {
    skipped++;
    skipReasons.set(why, (skipReasons.get(why) || 0) + 1);
  };

  rows.forEach((row, idx) => {
    const rawSymbol = row[colSymbol || ''] || '';
    const symbol = rawSymbol.toUpperCase().replace(/[^A-Z0-9/\-.]/g, '');
    // Summary / balance rows are not trades and are not counted as skipped
    if (!symbol || ['TOTAL', 'SUMMARY', 'DEPOSIT', 'WITHDRAWAL', 'BALANCE'].some((k) => symbol.includes(k))) return;

    const date = normalizeDate(row[colDate || ''] || '');
    if (!date) return skip('unreadable date');

    const entryPrice = cleanNum(colEntryPrice ? row[colEntryPrice] : 0);
    if (!(entryPrice > 0)) return skip('missing entry price');

    const rawQty = cleanNum(colQuantity ? row[colQuantity] : 0);
    const quantity = Math.abs(rawQty);
    if (!(quantity > 0)) return skip('missing quantity');

    const time = colTime && row[colTime] ? normalizeTime(row[colTime]) : '09:30';

    let direction: TradeDirection = rawQty < 0 ? 'short' : 'long';
    if (colDirection && row[colDirection]) {
      const v = row[colDirection].toLowerCase();
      if (v.includes('short') || v.includes('sell') || v.startsWith('s')) direction = 'short';
      else if (v.includes('long') || v.includes('buy') || v.startsWith('b') || v.startsWith('l')) direction = 'long';
    }

    const exitRaw = colExitPrice ? cleanNum(row[colExitPrice]) : 0;
    const exitPrice = exitRaw > 0 ? exitRaw : entryPrice;
    const fees = Math.abs(cleanNum(colFees ? row[colFees] : 0));

    let netPnl: number;
    if (colPnl && row[colPnl] !== undefined && row[colPnl] !== '') {
      netPnl = cleanNum(row[colPnl]);
    } else if (exitRaw > 0) {
      netPnl = (exitPrice - entryPrice) * quantity * (direction === 'long' ? 1 : -1) - fees;
    } else {
      return skip('no P&L and no exit price');
    }

    const declared = colAsset ? (row[colAsset] || '').toLowerCase() : '';
    const assetClass = (ASSET_CLASSES as string[]).includes(declared) ? (declared as AssetClass) : inferAssetClass(symbol);

    parsed.push(
      makeTrade({
        id: `imp-${platform}-${date}-${time}-${symbol}-${entryPrice}-${quantity}-${idx}`,
        date,
        time,
        symbol,
        assetClass,
        direction,
        entryPrice,
        exitPrice,
        quantity,
        fees,
        netPnl,
        strategy: (colStrategy && row[colStrategy]) || 'Imported Execution',
        notes: (colNotes && row[colNotes]) || `Imported from ${platform.toUpperCase()} statement.`,
      })
    );
  });

  if (skipped > 0) {
    warnings.push(`Skipped ${skipped} row${skipped === 1 ? '' : 's'}: ${[...skipReasons.entries()].map(([w, n]) => `${n}× ${w}`).join(', ')}.`);
  }
  return finish(platform, headers, rows, parsed, warnings, existingTrades);
}

// ---------------------------------------------------------------------------------------------- ThinkorSwim

function parseThinkorswim(headers: string[], rows: Record<string, string>[], existing: Trade[]): ParsedCsvResult {
  const warnings: string[] = [];
  const fills: Fill[] = [];
  let skipped = 0;
  rows.forEach((r, i) => {
    const time = parseWallClock(r['Exec Time'] || '');
    const side = /^b/i.test(r['Side'] || '') ? 'buy' : /^s/i.test(r['Side'] || '') ? 'sell' : null;
    const qty = Math.abs(cleanNum(r['Qty']));
    const price = cleanNum(r['Price'] || r['Net Price']);
    const symbol = (r['Symbol'] || '').toUpperCase().replace(/[^A-Z0-9./-]/g, '');
    if (time === null || !side || !(qty > 0) || !(price > 0) || !symbol) {
      skipped++;
      return;
    }
    fills.push({ time, symbol, side, qty, price, fee: 0, seq: i });
  });
  fills.sort((a, b) => a.time - b.time || a.seq - b.seq);

  const paired = pairFills(fills, { allowShort: true });
  const trades = paired.trades.map((p) =>
    pairedToTrade(p, {
      symbol: p.symbol,
      assetClass: inferAssetClass(p.symbol),
      timezone: 'utc',
      idPrefix: 'tos',
      strategy: 'Imported Execution',
      notes: ['Imported from ThinkorSwim executions (entry and exit fills paired).'],
    })
  );
  if (paired.orphans.length) warnings.push(`${paired.orphans.length} closing execution(s) had no matching open in this file.`);
  if (skipped) warnings.push(`Skipped ${skipped} row${skipped === 1 ? '' : 's'} that could not be read.`);
  return finish('thinkorswim', headers, rows, trades, warnings, existing);
}

// ---------------------------------------------------------------------------------------------- TradingView

function parseTradingView(headers: string[], rows: Record<string, string>[], existing: Trade[]): ParsedCsvResult {
  const warnings: string[] = [];
  const byTrade = new Map<string, { entry?: Record<string, string>; exit?: Record<string, string> }>();
  rows.forEach((r) => {
    const id = r['Trade #'];
    if (!id) return;
    const g = byTrade.get(id) || {};
    if (/^entry/i.test(r['Type'] || '')) g.entry = r;
    else if (/^exit/i.test(r['Type'] || '')) g.exit = r;
    byTrade.set(id, g);
  });

  const trades: Trade[] = [];
  let skipped = 0;
  for (const [id, g] of byTrade) {
    if (!g.entry || !g.exit) {
      skipped++;
      continue;
    }
    const entryDate = normalizeDate(g.entry['Date/Time']);
    const exitDate = normalizeDate(g.exit['Date/Time']);
    const entryPrice = cleanNum(g.entry['Price']);
    const exitPrice = cleanNum(g.exit['Price']);
    const quantity = Math.abs(cleanNum(g.entry['Contracts'] || g.exit['Contracts']));
    if (!entryDate || !(entryPrice > 0) || !(quantity > 0)) {
      skipped++;
      continue;
    }
    const direction: TradeDirection = /short/i.test(g.entry['Type']) ? 'short' : 'long';
    const profit = g.exit['Profit'];
    const netPnl = profit !== undefined && profit !== '' ? cleanNum(profit) : (exitPrice - entryPrice) * quantity * (direction === 'long' ? 1 : -1);
    const symbol = 'TRADINGVIEW';
    trades.push(
      makeTrade({
        id: `imp-tradingview-${id}-${entryDate}-${entryPrice}-${quantity}`,
        date: entryDate,
        time: normalizeTime(g.entry['Date/Time']),
        exitDate: exitDate || entryDate,
        exitTime: normalizeTime(g.exit['Date/Time']),
        symbol,
        assetClass: 'stocks',
        direction,
        entryPrice,
        exitPrice: exitPrice > 0 ? exitPrice : entryPrice,
        quantity,
        fees: 0,
        netPnl,
        strategy: g.entry['Signal'] || 'Imported Execution',
        notes: 'Imported from TradingView strategy report. The export has no symbol, so edit it if needed.',
      })
    );
  }
  if (skipped) warnings.push(`Skipped ${skipped} trade${skipped === 1 ? '' : 's'} without a matching entry/exit row.`);
  return finish('tradingview', headers, rows, trades, warnings, existing);
}

// ---------------------------------------------------------------------------------------------- samples

export function getSampleCsv(broker: SampleBroker): string {
  if (broker === 'binance_spot') return SAMPLE_BINANCE_SPOT_CSV;
  if (broker === 'binance_futures') return SAMPLE_BINANCE_FUTURES_CSV;

  if (broker === 'generic') {
    return `Date,Time,Symbol,AssetClass,Direction,EntryPrice,ExitPrice,Quantity,Fees,NetPnL,Strategy,Notes
2026-10-24,09:35,NVDA,stocks,long,138.50,143.20,100,1.50,468.50,Breakout & Retest,Clean daily breakout over 138 key level
2026-10-24,10:15,TSLA,stocks,short,248.00,242.50,75,1.25,411.25,VWAP Reversal,Rejected 250 psychological resistance
2026-10-25,09:40,AAPL,stocks,long,228.00,225.50,120,2.00,-302.00,Opening Range Breakout,Failed expansion stopped out at plan
2026-10-26,11:00,QQQ,options,long,488.20,492.80,50,2.50,227.50,Trend Continuation,Strong tech bid into power hour
2026-10-27,09:50,AMD,stocks,long,154.00,158.40,90,1.80,394.20,Liquidity Sweep,Swept pre-market low and reclaimed`;
  }

  if (broker === 'tos') {
    return `Exec Time,Spread,Side,Qty,Pos Effect,Symbol,Exp,Strike,Type,Price,Net Price,Order Type
10/24/26 09:35:12,STOCK,BUY,100,TO OPEN,NVDA,,,STOCK,138.50,138.50,LMT
10/24/26 10:12:45,STOCK,SELL,100,TO CLOSE,NVDA,,,STOCK,143.20,143.20,LMT
10/25/26 09:40:02,STOCK,BUY,120,TO OPEN,AAPL,,,STOCK,228.00,228.00,MKT
10/25/26 10:05:19,STOCK,SELL,120,TO CLOSE,AAPL,,,STOCK,225.50,225.50,STP`;
  }

  if (broker === 'ibkr') {
    return `DataDiscriminator,Asset Class,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Realized P/L
Order,STK,USD,MSFT,"2026-10-24, 09:30:00",50,420.00,428.50,-21000.00,1.00,424.00
Order,STK,USD,AMZN,"2026-10-25, 10:15:22",80,185.00,182.25,-14800.00,1.20,-221.20
Order,STK,USD,META,"2026-10-26, 09:45:10",40,580.00,594.00,-23200.00,1.00,559.00`;
  }

  return `Trade #,Type,Signal,Date/Time,Price,Contracts,Profit,Cum. Profit
1,Entry Long,Buy,2026-10-24 09:30,138.50,100,,
1,Exit Long,Sell,2026-10-24 10:15,143.20,100,470.00,470.00
2,Entry Long,Buy,2026-10-25 09:40,228.00,120,,
2,Exit Long,Sell,2026-10-25 10:05,225.50,120,-300.00,170.00`;
}
