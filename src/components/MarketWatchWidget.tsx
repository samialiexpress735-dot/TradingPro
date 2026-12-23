import React, { useEffect, useState } from 'react';
import { Radio, Clock } from 'lucide-react';
import { BinanceTicker } from './MarketPulseBar';
import { getDetailedSessionClock, DetailedSessionClock } from '../utils/sessionHelper';
import { formatPrice } from '../utils/formatters';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'DOGEUSDT', 'XRPUSDT'];

// Public endpoints, no API key. Futures first (matches the old server); spot market data if futures is unreachable.
const SOURCES = [
  'https://fapi.binance.com/fapi/v1/ticker/24hr',
  `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(SYMBOLS))}`,
];

type Price = Pick<BinanceTicker, 'symbol' | 'baseSymbol' | 'lastPrice' | 'priceChangePercent'>;

async function fetchPrices(): Promise<Price[]> {
  for (const url of SOURCES) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) continue;
      const rows: { symbol: string; lastPrice: string; priceChangePercent: string }[] = await res.json();
      const prices = SYMBOLS.flatMap((symbol) => {
        const row = rows.find((r) => r.symbol === symbol);
        return row
          ? [{ symbol, baseSymbol: symbol, lastPrice: Number(row.lastPrice), priceChangePercent: Number(row.priceChangePercent) }]
          : [];
      });
      if (prices.length > 0) return prices;
    } catch {
      // try the next source
    }
  }
  throw new Error('No price source reachable');
}

/**
 * Market Watch: live prices as a dashboard widget (TradeZella has no ticker bar; its dashboard is made of widgets).
 * Data comes straight from Binance in the browser (no server needed, so it works on Vercel), refreshed every 20 s.
 */
export const MarketWatchWidget: React.FC = () => {
  const [tickers, setTickers] = useState<Price[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [clock, setClock] = useState<DetailedSessionClock>(() => getDetailedSessionClock());

  useEffect(() => {
    const id = setInterval(() => setClock(getDetailedSessionClock()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const prices = await fetchPrices();
        if (alive) {
          setTickers(prices);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    const id = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <section className="bg-surface border border-line rounded-2xl p-5 shadow-xs" aria-label="Market Watch">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-ink flex items-center gap-2">
          <Radio className={`w-4 h-4 ${failed ? 'text-faint' : 'text-profit'}`} aria-hidden />
          Market Watch
        </h2>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="font-semibold text-ink-soft">{clock.activeKillZone || 'Market session'}</span>
          <span className="flex items-center gap-1 font-mono">
            <Clock className="w-3 h-3" aria-hidden /> {clock.localTime}
          </span>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-muted py-4">Loading prices…</p>
      ) : failed || tickers.length === 0 ? (
        <p className="text-xs text-muted py-4">Live prices are unavailable right now. They refresh automatically.</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {tickers.slice(0, 6).map((t) => {
            const up = t.priceChangePercent >= 0;
            return (
              <li key={t.symbol} className="rounded-xl border border-line-soft bg-surface-alt px-3 py-2.5">
                <p className="text-xs font-bold text-ink">{t.baseSymbol || t.symbol}</p>
                <p className="mt-0.5 font-mono text-sm text-ink">{formatPrice(t.lastPrice)}</p>
                <p className={`mt-0.5 text-xs font-semibold font-mono ${up ? 'text-profit' : 'text-loss'}`}>
                  {up ? '+' : ''}
                  {t.priceChangePercent.toFixed(2)}%
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
