import React, { useState, useMemo, useRef, useEffect } from 'react';
import { EquityPoint } from '../types/trade';
import { ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';

interface EquityChartProps {
  data: EquityPoint[];
  startingBalance: number;
}

export const EquityChart: React.FC<EquityChartProps> = ({ data, startingBalance }) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'equity' | 'pnl'>('equity');
  const [curveMode, setCurveMode] = useState<'actual' | 'disciplined' | 'compare'>('actual');
  // 'trades': one evenly spaced slot per trade / cash flow (default). 'time': spaced by when each happened.
  const [xAxis, setXAxis] = useState<'trades' | 'time'>('trades');

  // Render the SVG at its real pixel size (1 SVG unit = 1 CSS px) so it fills the card
  // at any width instead of being letterboxed, and text stays legible on phones.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 280 });
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = Math.max(260, Math.round(el.clientWidth));
      const h = Math.max(w < 520 ? 230 : 290, Math.round(el.clientHeight));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // "Capital" (shown once there are deposits/withdrawals) is longer than "Base", so it needs a little more room.
  const roomForLabel = viewMode === 'equity' && data.some((d) => d.cashFlow !== undefined) ? 12 : 0;
  const pad = size.w < 520
    ? { top: 16, right: 34 + roomForLabel, bottom: 26, left: 48 }
    : { top: 20, right: 40 + roomForLabel, bottom: 30, left: 60 };

  const finalPoint = data.length > 0 ? data[data.length - 1] : null;
  const totalDisciplineDelta = finalPoint ? finalPoint.disciplineDelta || 0 : 0;

  // Equity = real account balance, with a step + marker for every deposit/withdrawal.
  // P&L = pure trading performance, so cash flows are left out entirely.
  const series = useMemo(
    () => (viewMode === 'pnl' ? data.filter((d) => d.cashFlow === undefined) : data),
    [data, viewMode]
  );
  const hasCashFlows = data.some((d) => d.cashFlow !== undefined);

  // The time axis needs at least two events at different moments (imports without times stack on one instant).
  const canUseTimeAxis = series.length > 2 && series[series.length - 1].ts > series[1].ts;
  const useTimeAxis = xAxis === 'time' && canUseTimeAxis;

  const {
    minVal,
    maxVal,
    pathD,
    areaD,
    disciplinedPathD,
    capitalPathD,
    points,
    baselineY,
    xTicks,
  } = useMemo(() => {
    if (!series || series.length === 0) {
      return {
        minVal: 0,
        maxVal: 1,
        pathD: '',
        areaD: '',
        disciplinedPathD: '',
        capitalPathD: '',
        points: [],
        baselineY: 0,
        xTicks: [] as { x: number; label: string }[],
      };
    }

    // Value shown for a point: balance (equity view) or balance minus the capital in the account (P&L view).
    const valueOf = (d: EquityPoint) => (viewMode === 'equity' ? d.equity : d.equity - d.capital);
    const discValueOf = (d: EquityPoint) =>
      viewMode === 'equity' ? d.disciplinedEquity ?? d.equity : (d.disciplinedEquity ?? d.equity) - d.capital;

    const actualVals = series.map(valueOf);
    const discVals = series.map(discValueOf);

    const allValues = [...actualVals, ...(curveMode !== 'actual' ? discVals : [])];
    const rawMin = Math.min(...allValues);
    const rawMax = Math.max(...allValues);

    // Pad limits
    // The old fixed $100 floor flattened any account whose moves were smaller than that
    // (a $0.20 gain on a $1 account was invisible). Floor scales with the balance instead.
    const minRange = Math.max(0.01, Math.min(100, Math.abs(rawMax) * 0.01));
    const range = Math.max(minRange, rawMax - rawMin);
    const min = rawMin - range * 0.08;
    const max = rawMax + range * 0.12;

    const width = size.w;
    const height = size.h;
    const padding = pad;

    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    // Time axis: the opening point sits a little before the first event, every other point at its timestamp.
    const firstTs = series.length > 1 ? series[1].ts : 0;
    const lastTs = series[series.length - 1].ts;
    const lead = Math.max((lastTs - firstTs) * 0.04, 3_600_000);
    const domainStart = firstTs - lead;
    const scaleX = (i: number) =>
      useTimeAxis
        ? padding.left + (((i === 0 ? domainStart : series[i].ts) - domainStart) / (lastTs - domainStart)) * chartW
        : padding.left + (i / Math.max(1, series.length - 1)) * chartW;

    // A handful of date labels along the bottom (time axis only).
    const xTicks: { x: number; label: string }[] = [];
    if (useTimeAxis) {
      const spanDays = (lastTs - firstTs) / 86_400_000;
      const fmt: Intl.DateTimeFormatOptions =
        spanDays > 300 ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' };
      const count = size.w < 520 ? 3 : 5;
      for (let k = 0; k < count; k++) {
        const t = firstTs + ((lastTs - firstTs) * k) / (count - 1);
        xTicks.push({
          x: padding.left + ((t - domainStart) / (lastTs - domainStart)) * chartW,
          label: new Date(t).toLocaleDateString('en-US', fmt),
        });
      }
    }
    const scaleY = (v: number) => padding.top + chartH - ((v - min) / (max - min)) * chartH;
    const clampY = (y: number) => Math.max(padding.top, Math.min(padding.top + chartH, y));

    const pts = series.map((d, i) => {
      const val = valueOf(d);
      const discVal = discValueOf(d);
      // In the equity view a cash-flow point is a vertical step: the curve stays level up to this
      // x, then jumps by the amount. `fromY` is where the jump starts (the level just before it).
      const flow = viewMode === 'equity' ? d.cashFlow : undefined;

      return {
        x: scaleX(i),
        y: scaleY(val),
        discY: scaleY(discVal),
        fromY: flow !== undefined ? scaleY(val - flow) : scaleY(val),
        fromDiscY: flow !== undefined ? scaleY(discVal - flow) : scaleY(discVal),
        flow,
        raw: d,
        val,
        discVal,
      };
    });

    // Smooth between trades, and a straight vertical step at a cash flow.
    const buildPath = (yOf: (p: (typeof pts)[number]) => number, fromYOf: (p: (typeof pts)[number]) => number) => {
      let d = '';
      pts.forEach((pt, i) => {
        if (i === 0) {
          d += `M ${pt.x} ${yOf(pt)}`;
          return;
        }
        const prev = pts[i - 1];
        const midX = prev.x + (pt.x - prev.x) / 2;
        if (pt.flow !== undefined) {
          const fromY = fromYOf(pt);
          d += ` C ${midX} ${yOf(prev)}, ${midX} ${fromY}, ${pt.x} ${fromY} L ${pt.x} ${yOf(pt)}`;
        } else {
          d += ` C ${midX} ${yOf(prev)}, ${midX} ${yOf(pt)}, ${pt.x} ${yOf(pt)}`;
        }
      });
      return d;
    };

    const pD = buildPath((p) => p.y, (p) => p.fromY);
    const dD = buildPath((p) => p.discY, (p) => p.fromDiscY);

    // The dashed reference line. Equity view: capital in the account over time (flat until a cash flow,
    // then a step), so the gap between the curve and the line is profit. P&L view: zero.
    let cD = '';
    let back = '';
    let baseY = clampY(scaleY(viewMode === 'equity' ? series[0].capital : 0));
    if (viewMode === 'equity') {
      const capYs = pts.map((pt) => clampY(scaleY(pt.raw.capital)));
      capYs.forEach((y, i) => {
        cD += i === 0 ? `M ${pts[i].x} ${y}` : ` L ${pts[i].x} ${capYs[i - 1]} L ${pts[i].x} ${y}`;
      });
      // Close the area along the capital line (walked backwards) so the fill is exactly the profit.
      for (let i = pts.length - 1; i >= 0; i--) {
        back += ` L ${pts[i].x} ${capYs[i]}`;
        if (i > 0 && capYs[i - 1] !== capYs[i]) back += ` L ${pts[i].x} ${capYs[i - 1]}`;
      }
      baseY = capYs[capYs.length - 1];
    } else {
      back = ` L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY}`;
    }
    const aD = `${pD}${back} Z`;

    return {
      minVal: min,
      maxVal: max,
      pathD: pD,
      areaD: aD,
      disciplinedPathD: dD,
      capitalPathD: cD,
      points: pts,
      baselineY: baseY,
      xTicks,
    };
  }, [series, viewMode, curveMode, useTimeAxis, size.w, size.h]);

  // Nearest point to a horizontal position in the chart. Works for any spacing, so it serves both axes.
  const nearestIndex = (x: number): number | null => {
    if (points.length === 0) return null;
    let best = 0;
    let bestDist = Infinity;
    points.forEach((pt, i) => {
      const dist = Math.abs(pt.x - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  };
  const activePoint = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : points[points.length - 1];

  // Trading result only: balance minus the capital that was actually in the account. A deposit is not
  // profit and a withdrawal is not a loss. The % is time-weighted (see generateEquityCurve), so it
  // does not change retroactively when cash is added or removed.
  const netGain = finalPoint ? finalPoint.equity - finalPoint.capital : 0;
  const returnPct = finalPoint ? finalPoint.returnPct : 0;
  const isPositive = netGain >= 0;

  // Highest balance so far, shifted by cash flows exactly like the drawdown peak (peak - drawdown = equity).
  const peakEquity = finalPoint
    ? viewMode === 'equity'
      ? finalPoint.equity + finalPoint.drawdown
      : finalPoint.equity - finalPoint.capital + finalPoint.drawdown
    : startingBalance;

  // Y-axis labels: add decimals when the visible range is small so cents are not rounded away
  const axisSpan = maxVal - minVal;
  const axisDecimals = axisSpan >= 20 ? 0 : axisSpan >= 2 ? 1 : 2;
  const formatAxisValue = (v: number) =>
    `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', {
      minimumFractionDigits: axisDecimals,
      maximumFractionDigits: axisDecimals,
    })}`;

  return (
    <div className="flex-1 flex flex-col bg-surface border border-line rounded-2xl p-5 shadow-xs relative overflow-hidden">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-profit-solid animate-pulse"></span>
            <h3 className="text-xs font-bold text-ink-soft uppercase tracking-wider">Equity Curve</h3>
            {totalDisciplineDelta > 0 && (
              <span className="text-[10px] font-mono font-bold bg-profit-bg text-profit border border-profit-line px-2 py-0.5 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                +${totalDisciplineDelta.toLocaleString()} Discipline Alpha
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-2xl font-bold font-mono text-ink tracking-tight">
              {viewMode === 'pnl'
                ? `${(activePoint?.val ?? 0) < 0 ? '-' : ''}$${Math.abs(activePoint?.val ?? 0).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : `$${(activePoint?.raw.equity ?? startingBalance).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </span>
            <span
              className={`text-sm font-mono font-semibold px-2 py-0.5 rounded-md ${
                isPositive
                  ? 'bg-profit-bg text-profit border border-profit-line'
                  : 'bg-loss-bg text-loss border border-loss-line'
              }`}
            >
              {isPositive ? '+' : '-'}${Math.abs(netGain).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (
              {returnPct.toFixed(2)}%)
            </span>
          </div>
        </div>

        {/* View mode & Curve filter toggles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Curve Filter: Actual vs Disciplined vs Compare */}
          <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line text-xs font-medium">
            <button
              onClick={() => setCurveMode('actual')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                curveMode === 'actual'
                  ? 'bg-brand-solid text-white shadow-xs font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
              title="Show actual execution equity curve"
            >
              Actual
            </button>
            <button
              onClick={() => setCurveMode('disciplined')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                curveMode === 'disciplined'
                  ? 'bg-profit-solid text-white shadow-xs font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
              title="What-if equity if all mistake losses were eliminated"
            >
              <span>Disciplined</span>
            </button>
            <button
              onClick={() => setCurveMode('compare')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                curveMode === 'compare'
                  ? 'bg-accent text-white shadow-xs font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
              title="Overlay both actual and disciplined curves"
            >
              Compare
            </button>
          </div>

          {/* View mode toggle */}
          <div className="flex items-center gap-1 bg-sunken p-1 rounded-xl border border-line-brand text-xs font-medium">
            <button
              onClick={() => setViewMode('equity')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                viewMode === 'equity'
                  ? 'bg-brand-solid text-white shadow-xs font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Equity
            </button>
            <button
              onClick={() => setViewMode('pnl')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                viewMode === 'pnl'
                  ? 'bg-brand-solid text-white shadow-xs font-semibold'
                  : 'text-muted hover:text-ink'
              }`}
            >
              P&amp;L
            </button>
          </div>

          {/* X axis: even spacing per trade, or true time */}
          <div
            className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line text-xs font-medium"
            role="group"
            aria-label="Chart x-axis"
          >
            <button
              onClick={() => setXAxis('trades')}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                !useTimeAxis ? 'bg-brand-solid text-white shadow-xs font-semibold' : 'text-muted hover:text-ink'
              }`}
              title="One evenly spaced point per trade or cash flow"
            >
              Trades
            </button>
            <button
              onClick={() => setXAxis('time')}
              disabled={!canUseTimeAxis}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                useTimeAxis ? 'bg-brand-solid text-white shadow-xs font-semibold' : 'text-muted hover:text-ink'
              }`}
              title={
                canUseTimeAxis
                  ? 'Space points by when they happened, so gaps in time show as gaps on the chart'
                  : 'Needs trades or cash flows at different times'
              }
            >
              Time
            </button>
          </div>
        </div>
      </div>

      {/* Comparison Legend if in compare mode */}
      {curveMode === 'compare' && (
        <div className="flex items-center gap-4 mb-2 text-[11px] font-mono">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 bg-profit-solid rounded-full inline-block"></span>
            <span className="text-ink font-semibold">Disciplined Curve (No Mistakes)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 bg-brand-solid rounded-full inline-block"></span>
            <span className="text-muted">Actual Curve</span>
          </div>
          <span className="text-faint ml-auto">
            Discipline Gap: <strong className="text-profit">+${totalDisciplineDelta.toFixed(2)}</strong>
          </span>
        </div>
      )}

      {/* SVG Container */}
      <div className="relative w-full flex-1 flex flex-col overflow-hidden select-none">
        {/* Chart area: grows with the card when the dashboard grid stretches it */}
        <div ref={wrapRef} className="relative flex-1 min-h-[230px] sm:min-h-[290px]">
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          width={size.w}
          height={size.h}
          role="img"
          aria-label="Equity curve chart"
          className="absolute inset-0 block max-w-full overflow-visible touch-pan-y"
          onMouseLeave={() => setHoverIndex(null)}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setHoverIndex(nearestIndex(touch.clientX - rect.left));
          }}
          onTouchEnd={() => {}}
        >
          <defs>
            <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--profit)" stopOpacity="0.25" />
              <stop offset="70%" stopColor="var(--profit)" stopOpacity="0.06" />
              <stop offset="100%" stopColor="var(--profit)" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="underwaterGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--loss)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--loss)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid lines */}
          {[0.2, 0.4, 0.6, 0.8].map((ratio) => {
            const y = pad.top + ratio * (size.h - pad.top - pad.bottom);
            const val = maxVal - ratio * (maxVal - minVal);
            return (
              <g key={ratio}>
                <line x1={pad.left} y1={y} x2={size.w - pad.right} y2={y} stroke="var(--line-soft)" strokeDasharray="3 3" strokeWidth="1" />
                <text x={pad.left - 8} y={y + 4} fill="var(--faint)" fontSize="10" textAnchor="end" fontFamily="Geist Mono, ui-monospace, monospace">
                  {formatAxisValue(val)}
                </text>
              </g>
            );
          })}

          {/* Reference line: capital in the account (steps with deposits/withdrawals) or zero in P&L view */}
          {viewMode === 'equity' && capitalPathD ? (
            <path d={capitalPathD} fill="none" stroke="var(--faint)" strokeDasharray="4 4" strokeWidth="1.2" />
          ) : (
            <line
              x1={pad.left}
              y1={baselineY}
              x2={size.w - pad.right}
              y2={baselineY}
              stroke="var(--faint)"
              strokeDasharray="4 4"
              strokeWidth="1.2"
            />
          )}
          <text x={size.w - pad.right + 5} y={baselineY + 3} fill="var(--faint)" fontSize="9" textAnchor="start" fontFamily="Geist Mono, ui-monospace, monospace">
            {viewMode === 'equity' && hasCashFlows ? 'Capital' : 'Base'}
          </text>

          {/* Area fill for actual */}
          {curveMode === 'actual' && areaD && (
            <path
              d={areaD}
              fill={isPositive ? 'url(#equityGrad)' : 'url(#underwaterGrad)'}
            />
          )}

          {/* Disciplined path if compare or disciplined */}
          {(curveMode === 'disciplined' || curveMode === 'compare') && disciplinedPathD && (
            <path
              d={disciplinedPathD}
              fill="none"
              stroke="var(--profit)"
              strokeWidth={curveMode === 'disciplined' ? '2.5' : '2'}
              strokeDasharray={curveMode === 'compare' ? '5 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Actual trend line */}
          {curveMode !== 'disciplined' && pathD && (
            <path
              d={pathD}
              fill="none"
              stroke={curveMode === 'compare' ? 'var(--brand)' : isPositive ? 'var(--profit)' : 'var(--loss)'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* One invisible layer picks the nearest point under the pointer */}
          <rect
            x={pad.left}
            y={pad.top}
            width={Math.max(0, size.w - pad.left - pad.right)}
            height={Math.max(0, size.h - pad.top - pad.bottom)}
            fill="transparent"
            className="cursor-pointer"
            data-testid="chart-hover-layer"
            onMouseMove={(e) => {
              const svg = e.currentTarget.ownerSVGElement;
              if (!svg) return;
              setHoverIndex(nearestIndex(e.clientX - svg.getBoundingClientRect().left));
            }}
          />

          {points.map((pt, i) => (
            <g key={i}>
              {/* Highlight circle on hover or at last point */}
              {(hoverIndex === i || (hoverIndex === null && i === points.length - 1)) && (
                <>
                  <line
                    x1={pt.x}
                    y1={pad.top}
                    x2={pt.x}
                    y2={size.h - pad.bottom}
                    stroke="var(--brand)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <circle cx={pt.x} cy={pt.y} r="6" fill="var(--surface)" stroke="var(--brand)" strokeWidth="2.5" />
                  <circle cx={pt.x} cy={pt.y} r="2.5" fill="var(--brand)" />
                  {curveMode === 'compare' && (
                    <circle cx={pt.x} cy={pt.discY} r="4" fill="var(--surface)" stroke="var(--profit)" strokeWidth="2" />
                  )}
                </>
              )}
            </g>
          ))}

          {/* Date labels (time axis) */}
          {xTicks.map((tick, i) => (
            <text
              key={`xt-${i}`}
              x={tick.x}
              y={size.h - 8}
              fill="var(--faint)"
              fontSize="10"
              textAnchor="middle"
              fontFamily="Geist Mono, ui-monospace, monospace"
            >
              {tick.label}
            </text>
          ))}

          {/* Deposit / withdrawal markers sit on top of the hover columns so their tooltip shows */}
          {points.map((pt, i) => {
            if (pt.flow === undefined) return null;
            const isDeposit = pt.flow > 0;
            const amount = Math.abs(pt.flow).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const label = `${isDeposit ? 'Deposit +' : 'Withdrawal -'}$${amount}`;
            const s = 6;
            // deposit: ▲ just below the new level; withdrawal: ▼ just above it, so the curve stays visible
            const tri = isDeposit
              ? `M ${pt.x} ${pt.y + 3} l ${s} ${s * 1.6} l ${-2 * s} 0 Z`
              : `M ${pt.x} ${pt.y - 3} l ${s} ${-s * 1.6} l ${-2 * s} 0 Z`;
            return (
              <g key={`flow-${i}`} className="cursor-pointer" onMouseEnter={() => setHoverIndex(i)} onClick={() => setHoverIndex(i)}>
                <title>{`${label}${pt.raw.cashFlowNote ? ` · ${pt.raw.cashFlowNote}` : ''} · ${pt.raw.date}`}</title>
                <path d={tri} fill="var(--brand)" stroke="var(--surface)" strokeWidth="1.5" strokeLinejoin="round" />
                {/* larger invisible target so the marker is easy to hover / tap */}
                <circle cx={pt.x} cy={pt.y + (isDeposit ? 9 : -9)} r="12" fill="transparent" />
              </g>
            );
          })}
        </svg>
        </div>

        {/* Floating tooltip */}
        {activePoint && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] sm:text-xs border-t border-line-soft pt-2.5 mt-1 text-muted font-mono gap-1.5">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <span>Date: <strong className="text-ink">{activePoint.raw.date}</strong></span>
              {activePoint.raw.symbol && (
                <span>Trade: <strong className="text-brand">{activePoint.raw.symbol}</strong></span>
              )}
              {viewMode === 'equity' && activePoint.raw.cashFlow !== undefined && (
                <span>
                  {activePoint.raw.cashFlow > 0 ? 'Deposit' : 'Withdrawal'}:{' '}
                  <strong className="text-brand">
                    {activePoint.raw.cashFlow > 0 ? '+' : '-'}${Math.abs(activePoint.raw.cashFlow).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </strong>
                  {activePoint.raw.cashFlowNote ? <span className="text-faint"> ({activePoint.raw.cashFlowNote})</span> : null}
                </span>
              )}
              {activePoint.raw.pnl !== undefined && activePoint.raw.pnl !== 0 && (
                <span>
                  P&amp;L:{' '}
                  <strong className={activePoint.raw.pnl >= 0 ? 'text-profit' : 'text-loss'}>
                    {activePoint.raw.pnl >= 0 ? '+' : '-'}${Math.abs(activePoint.raw.pnl).toFixed(2)}
                  </strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {activePoint.raw.disciplinedEquity && curveMode !== 'actual' && (
                <span>
                  Disciplined Equity: <strong className="text-profit">${activePoint.raw.disciplinedEquity.toLocaleString()}</strong>
                </span>
              )}
              <span>Peak: <strong className="text-ink">${peakEquity.toLocaleString()}</strong></span>
              {activePoint.raw.drawdown > 0 && (
                <span className="text-loss">
                  DD: -${activePoint.raw.drawdown.toFixed(2)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
