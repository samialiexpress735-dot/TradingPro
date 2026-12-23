# TradeZella features & layouts (Blueprint steps 0.1 and 0.5)

Sources: tradezella.com/features, independent reviews, and the four screenshots you shared (ref-1 newer dashboard, ref-2 backtesting, ref-3 Flipex admin dashboard, ref-4 older dashboard).
(`ref-1` newer dashboard, `ref-2` backtesting, `ref-3` Flipex admin dashboard, `ref-4` older dashboard).

## A. Feature inventory

| Area | What TradeZella offers | MVP? |
|---|---|---|
| Trade import | Auto-sync from 500+ brokers; CSV import | **Yes, Binance Futures CSV first** |
| Trade log | Every trade, advanced filtering, notes & comments, trade rating, setups & mistakes tags | **Yes** |
| Dashboard | KPI cards, cumulative and daily P&L charts, win-% donuts, calendar, open positions / recent trades | **Yes** |
| Daily journal | Per-day journal tied to that day's stats | **Yes (basic)** |
| Reports | 50+ reports: best/worst days, best setups, bad habits, expectancy, time-of-day | Phase 6 (core ones) |
| Playbook / Strategies | Define setups and rules, track performance per setup | Phase 7 |
| Notebook | Custom templates, trading plans, loss recaps, synced stats, sharing | Later |
| Trade replay | Tick-by-tick replay, time & sales, level 2, executions on chart | Later (needs market data) |
| Backtesting | Replay past data with a simulated order panel | Later (see section E) |
| Zella AI / AI integrations | Flags tilt and mistakes, auto-tags trades, ask ChatGPT/Claude | Later |
| Prop firm sync | Track prop accounts, rules, drawdown, payouts | Later |
| Spaces | Share journal with mentor / community | Later |
| Dashboard "Edit Widgets" | Rearrange or hide dashboard cards | Later |

## B. Navigation

**Sidebar** (ref-4 labels): *Add trade* (button with dropdown), Dashboard, Daily Journal, Trade Log, Reports,
Insights, Strategies (expandable), Notebook. The newer version (ref-1) is a slim icon-only rail with a "+" button at the top.

**Header** (ref-1 and ref-4): page title, then on the right: Filters dropdown, Date range picker, "All accounts" dropdown,
notifications bell, avatar. An **Import trades** button (purple) sits near the title with a
"Last imported ..." text beside it.

## C. Dashboard layout (from ref-1 and ref-4)

Light theme, white cards on a near-white page, soft borders, ~12px radius.

1. **Greeting row** (ref-1): "Good morning <name>!", "Last imported N months ago", *Edit Widgets*, *Import Trades*.
2. **KPI row**, five cards (ref-1):
   - Net P&L with a trade-count badge
   - Trade Expectancy
   - Profit Factor with a half-circle gauge (green/red)
   - Win % with a donut and small green/red winner/loser badges
   - Avg win/loss trade ratio with a split bar showing avg win (green) and avg loss (red)
   ref-4 shows an earlier version: Total P&L (+ "Trades in total"), Profit factor, Average winning trade (green), Average losing trade (red).
3. **Middle row**
   - *Score radar* (ref-1): triangle with three axes (Win %, Avg win/loss, Profit factor) and a 0-100 score underneath. TradeZella calls it Zella Score; ours will be a custom "Journal Score", since the real formula is not public.
   - *Daily Net Cumulative P&L*: area chart, green fill above zero and red below, gradient.
   - *Net Daily P&L*: bar chart, green up / red down. In ref-4 these two are tabs of one card.
   - *Winning % by Trades* and *Winning % by Days* (ref-4): donuts with winner/loser counts.
4. **Bottom row**
   - Tabs **Open Positions | Recent Trades**: table (Open date, Symbol, Net P&L; ref-4 also Volume, Execs).
   - **Calendar**: month title with prev/next arrows, Sun-Sat grid. Each day cell shows the day number, net P&L in bold and "N trades"; green tint for profit days, red tint for loss days, faded for days outside the month. No weekly totals column appears in either screenshot, so it is not in the MVP.

## D. Other screens

**Trade Log:** dense table (date, symbol, side, entry, exit, size, net P&L, setup, tags, rating) with filter bar; row click opens trade detail.
**Trade detail:** stats header, chart with entry/exit markers, notes editor, setup/tags/mistakes, rating, stop loss and risk (for R-multiple).
**Daily Journal:** calendar plus an entry editor with that day's P&L and trades.
**Reports:** tabs (Overview, By symbol, By day/time, By setup, Win vs Loss), each with chart + table.

## E. Backtesting layout (ref-2, later phase)

- Top bar: logo, current simulated date/time, replay progress slider, *Share* and *Close* buttons.
- Main area: one or two price charts side by side ("Add a second chart"), timeframe dropdown (1m to 1 week), drawing-tool rail on the left, indicators and "Go to" controls.
- Right panel with vertical tabs (Order, Details, Calendar, Add Chart). **Place Order**: advanced-order toggle, current vs initial balance, risk % chips (0.5 / 1 / 2 / 3 / 5), max risk % and amount, order type and market price, profit target, **stop loss (required)**, Reward vs Risk summary, Buy and Sell buttons.
- Bottom: playback controls (speed, play/pause, step size such as 10min) and a Positions table (Symbol, Direction, Quantity, Open/Close time, Entry, Exit, Unrealized/Realized P&L, Status).

## F. ref-3 (Flipex admin dashboard)

Not TradeZella. A light, minimal admin style: white cards on light grey, black pill for the active nav item, a line chart with tooltip, a donut, progress bars and a table with Filter/Export buttons. Treated as a secondary style reference only.

## G. Metrics to implement

Net P&L, win rate, profit factor, expectancy, average win, average loss, avg win/loss ratio, largest win/loss, average hold time,
day win %, max drawdown, R-multiple (needs stop loss/risk entered), fees paid, long vs short performance.
