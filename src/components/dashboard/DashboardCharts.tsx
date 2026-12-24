import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DayPoint } from '../../utils/dashboardMetrics';

/* Small SVG charts in the TradeZella dashboard style. Colors come from theme tokens, so dark mode works. */

const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const compact = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : a >= 100 ? a.toFixed(0) : a.toFixed(a >= 10 ? 1 : 2);
  return `${n < 0 ? '-' : ''}$${s}`;
};
const shortDate = (d: string) => {
  const [, m, day] = d.split('-').map(Number);
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${day}`;
};

/** Half-circle gauge: green share of the arc = gross profit / (gross profit + gross loss). */
export const HalfGauge: React.FC<{ greenShare: number; empty?: boolean }> = ({ greenShare, empty }) => {
  const r = 30;
  const c = Math.PI * r;
  const g = Math.max(0, Math.min(1, greenShare)) * c;
  const arc = `M 6 36 A ${r} ${r} 0 0 1 66 36`;
  return (
    <svg viewBox="0 0 72 42" className="w-[72px] h-[42px] shrink-0" role="img" aria-label={`Gross profit is ${Math.round(greenShare * 100)}% of gross volume`}>
      <path d={arc} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-sunken-strong" />
      {!empty && (
        <>
          <path d={arc} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-loss-solid" />
          <path d={arc} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-profit-solid" strokeDasharray={`${g} ${c}`} />
        </>
      )}
    </svg>
  );
};

/** Donut with win / breakeven / loss segments. */
export const Donut: React.FC<{ wins: number; losses: number; flat?: number; size?: number; label?: string }> = ({ wins, losses, flat = 0, size = 64, label }) => {
  const total = wins + losses + flat;
  const r = 24;
  const c = 2 * Math.PI * r;
  const seg = (n: number) => (total ? (n / total) * c : 0);
  const gW = seg(wins);
  const gF = seg(flat);
  const gL = seg(losses);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="shrink-0 -rotate-90" role="img" aria-label={label}>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" className="stroke-sunken-strong" />
      {total > 0 && (
        <>
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" className="stroke-profit-solid" strokeDasharray={`${gW} ${c}`} strokeDashoffset={0} />
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" className="stroke-faint" strokeDasharray={`${gF} ${c}`} strokeDashoffset={-gW} />
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" className="stroke-loss-solid" strokeDasharray={`${gL} ${c}`} strokeDashoffset={-(gW + gF)} />
        </>
      )}
    </svg>
  );
};

/** Green (avg win) and red (avg loss) bar, split by size. */
export const WinLossBar: React.FC<{ avgWin: number; avgLoss: number }> = ({ avgWin, avgLoss }) => {
  const total = avgWin + avgLoss;
  const w = total > 0 ? (avgWin / total) * 100 : 50;
  return (
    <div className="mt-2">
      <div className="flex h-1.5 rounded-full overflow-hidden bg-sunken-strong" role="img" aria-label={`Average win ${money(avgWin)}, average loss ${money(-avgLoss)}`}>
        {total > 0 && (
          <>
            <div className="bg-profit-solid" style={{ width: `${w}%` }} />
            <div className="bg-loss-solid flex-1" />
          </>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] font-mono font-semibold">
        <span className="text-profit">{money(avgWin)}</span>
        <span className="text-loss">{money(-avgLoss)}</span>
      </div>
    </div>
  );
};

/** Three-axis radar (triangle) with the score in the middle bottom. */
export const ScoreRadar: React.FC<{ score: number; winPct: number; rrPct: number; pfPct: number }> = ({ score, winPct, rrPct, pfPct }) => {
  const cx = 110;
  const cy = 100;
  const R = 70;
  const axes = [-90, 30, 150].map((deg) => (deg * Math.PI) / 180); // top, bottom-right, bottom-left
  const pt = (i: number, pct: number): [number, number] => [cx + Math.cos(axes[i]) * R * (pct / 100), cy + Math.sin(axes[i]) * R * (pct / 100)];
  const poly = (pcts: number[]) => pcts.map((p, i) => pt(i, p).join(',')).join(' ');
  const labels = [
    { text: 'Win %', x: cx, y: 16, anchor: 'middle' as const },
    { text: 'Profit factor', x: 214, y: 176, anchor: 'end' as const },
    { text: 'Avg win/loss', x: 6, y: 176, anchor: 'start' as const },
  ];
  // Axis order: top = Win %, bottom-right = Profit factor, bottom-left = Avg win/loss
  const values = [winPct, pfPct, rrPct];
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 190" className="w-full max-w-[260px]" role="img" aria-label={`Journal score ${score} out of 100`}>
        {[100, 66, 33].map((p) => (
          <polygon key={p} points={poly([p, p, p])} className="fill-none stroke-line" strokeWidth="1" />
        ))}
        {axes.map((_, i) => {
          const [x, y] = pt(i, 100);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="stroke-line" strokeWidth="1" />;
        })}
        <polygon points={poly(values)} className="fill-brand-solid/25 stroke-brand-solid" strokeWidth="2" strokeLinejoin="round" />
        {values.map((p, i) => {
          const [x, y] = pt(i, p);
          return <circle key={i} cx={x} cy={y} r="3.5" className="fill-brand-solid" />;
        })}
        {labels.map((l) => (
          <text key={l.text} x={l.x} y={l.y} textAnchor={l.anchor} className="fill-muted" fontSize="10.5">
            {l.text}
          </text>
        ))}
      </svg>
      <p className="text-xs text-muted -mt-1">
        Your Journal Score <span className="ml-1 px-2 py-0.5 rounded-md bg-profit-bg text-profit font-bold font-mono text-sm">{score}</span>
      </p>
    </div>
  );
};

/* ------------------------------------------------------------------------------------------- shared axes */

const H = 210;
/** Measures the width of a container so charts draw at real size (text stays readable in narrow cards). */
function useWidth(min = 240): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(480);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setW(Math.max(min, Math.round(el.getBoundingClientRect().width)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, w];
}

const PAD = { l: 46, r: 12, t: 12, b: 24 };

function scaleFor(values: number[]) {
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) {
    max = 1;
    min = -1;
  }
  const span = max - min;
  min -= span * 0.08;
  max += span * 0.08;
  const y = (v: number) => PAD.t + ((max - v) / (max - min)) * (H - PAD.t - PAD.b);
  return { min, max, y };
}

const EmptyChart: React.FC<{ text: string }> = ({ text }) => (
  <div className="h-[210px] flex items-center justify-center text-xs text-muted text-center px-6">{text}</div>
);

/** Cumulative net P&L by day: green above zero, red below. */
export const CumulativePnlChart: React.FC<{ series: DayPoint[] }> = ({ series }) => {
  const [wrapRef, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const g = useMemo(() => {
    if (series.length === 0) return null;
    const { y } = scaleFor(series.map((d) => d.cumulative));
    const xs = (i: number) => (series.length === 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + (i / (series.length - 1)) * (W - PAD.l - PAD.r));
    const zero = y(0);
    const pts = series.map((d, i) => [xs(i), y(d.cumulative)] as const);
    const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${zero.toFixed(1)} L${pts[0][0].toFixed(1)},${zero.toFixed(1)} Z`;
    const vals = series.map((d) => d.cumulative);
    const ticks = [Math.max(...vals, 0), 0, Math.min(...vals, 0)].filter((v, i, a) => a.indexOf(v) === i);
    return { y, xs, zero, pts, line, area, ticks };
  }, [series, W]);

  if (!g) return <div ref={wrapRef}><EmptyChart text="Import or log closed trades to see your cumulative P&L." /></div>;
  const h = hover !== null ? series[hover] : null;

  return (
    <div ref={wrapRef}>
      <div className="h-5 text-xs font-mono text-muted px-1 truncate">
        {h ? (
          <>
            {shortDate(h.date)} · <span className={h.cumulative >= 0 ? 'text-profit font-semibold' : 'text-loss font-semibold'}>{money(h.cumulative)}</span> cumulative · day {money(h.pnl)}
          </>
        ) : (
          'Hover the chart for daily values'
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W} height={H} className="block"
        role="img"
        aria-label="Daily net cumulative P&L"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((x - PAD.l) / (W - PAD.l - PAD.r)) * (series.length - 1));
          setHover(Math.max(0, Math.min(series.length - 1, i)));
        }}
      >
        <defs>
          <clipPath id="cum-above"><rect x="0" y="0" width={W} height={g.zero} /></clipPath>
          <clipPath id="cum-below"><rect x="0" y={g.zero} width={W} height={H - g.zero} /></clipPath>
          <linearGradient id="cum-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--profit-solid)', stopOpacity: 0.45 }} />
            <stop offset="100%" style={{ stopColor: 'var(--profit-solid)', stopOpacity: 0.04 }} />
          </linearGradient>
          <linearGradient id="cum-r" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--loss-solid)', stopOpacity: 0.45 }} />
            <stop offset="100%" style={{ stopColor: 'var(--loss-solid)', stopOpacity: 0.04 }} />
          </linearGradient>
        </defs>
        {g.ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={g.y(v)} y2={g.y(v)} className={v === 0 ? 'stroke-line-strong' : 'stroke-line-soft'} strokeDasharray={v === 0 ? '0' : '3 3'} />
            <text x={PAD.l - 6} y={g.y(v) + 3} textAnchor="end" fontSize="10" className="fill-faint font-mono">{compact(v)}</text>
          </g>
        ))}
        <path d={g.area} fill="url(#cum-g)" clipPath="url(#cum-above)" />
        <path d={g.area} fill="url(#cum-r)" clipPath="url(#cum-below)" />
        <path d={g.line} fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-profit-solid" clipPath="url(#cum-above)" />
        <path d={g.line} fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-loss-solid" clipPath="url(#cum-below)" />
        {series.length === 1 && <circle cx={g.pts[0][0]} cy={g.pts[0][1]} r="3.5" className={series[0].cumulative >= 0 ? 'fill-profit-solid' : 'fill-loss-solid'} />}
        {hover !== null && (
          <>
            <line x1={g.pts[hover][0]} x2={g.pts[hover][0]} y1={PAD.t} y2={H - PAD.b} className="stroke-line-strong" strokeDasharray="3 3" />
            <circle cx={g.pts[hover][0]} cy={g.pts[hover][1]} r="4" className="fill-surface stroke-ink" strokeWidth="2" />
          </>
        )}
        <text x={PAD.l} y={H - 6} fontSize="10" className="fill-faint font-mono">{shortDate(series[0].date)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize="10" className="fill-faint font-mono">{shortDate(series[series.length - 1].date)}</text>
      </svg>
    </div>
  );
};

/** Net P&L per day as bars. */
export const DailyPnlBars: React.FC<{ series: DayPoint[] }> = ({ series }) => {
  const [wrapRef, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const g = useMemo(() => {
    if (series.length === 0) return null;
    const { y } = scaleFor(series.map((d) => d.pnl));
    const slot = (W - PAD.l - PAD.r) / series.length;
    const bw = Math.max(2, Math.min(28, slot * 0.7));
    const zero = y(0);
    const vals = series.map((d) => d.pnl);
    const ticks = [Math.max(...vals, 0), 0, Math.min(...vals, 0)].filter((v, i, a) => a.indexOf(v) === i);
    return { y, slot, bw, zero, ticks };
  }, [series, W]);

  if (!g) return <div ref={wrapRef}><EmptyChart text="No closed trades in this range." /></div>;
  const h = hover !== null ? series[hover] : null;

  return (
    <div ref={wrapRef}>
      <div className="h-5 text-xs font-mono text-muted px-1 truncate">
        {h ? (
          <>
            {shortDate(h.date)} · <span className={h.pnl >= 0 ? 'text-profit font-semibold' : 'text-loss font-semibold'}>{money(h.pnl)}</span> · {h.tradeCount} trade{h.tradeCount === 1 ? '' : 's'}
          </>
        ) : (
          'Hover a bar for the day'
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label="Net daily P&L" onMouseLeave={() => setHover(null)}>
        {g.ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={g.y(v)} y2={g.y(v)} className={v === 0 ? 'stroke-line-strong' : 'stroke-line-soft'} strokeDasharray={v === 0 ? '0' : '3 3'} />
            <text x={PAD.l - 6} y={g.y(v) + 3} textAnchor="end" fontSize="10" className="fill-faint font-mono">{compact(v)}</text>
          </g>
        ))}
        {series.map((d, i) => {
          const x = PAD.l + i * g.slot + (g.slot - g.bw) / 2;
          const top = Math.min(g.y(d.pnl), g.zero);
          const hh = Math.max(1, Math.abs(g.y(d.pnl) - g.zero));
          return (
            <rect
              key={d.date}
              x={x}
              y={top}
              width={g.bw}
              height={hh}
              rx="1.5"
              className={`${d.pnl >= 0 ? 'fill-profit-solid' : 'fill-loss-solid'} ${hover === i ? 'opacity-100' : hover === null ? 'opacity-90' : 'opacity-50'}`}
              onMouseEnter={() => setHover(i)}
            />
          );
        })}
        <text x={PAD.l} y={H - 6} fontSize="10" className="fill-faint font-mono">{shortDate(series[0].date)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" fontSize="10" className="fill-faint font-mono">{shortDate(series[series.length - 1].date)}</text>
      </svg>
    </div>
  );
};
