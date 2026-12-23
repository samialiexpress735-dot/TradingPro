# Blueprint: TradePulse -> TradeZella look and feel

Base: `github.com/samialiexpress735-dot/Tradingpro` (Vite + React 19 + Express + Supabase, Vercel).
Legend: `[x]` done and verified · `[~]` delivered, waiting for your confirmation · `[ ]` not started.
A step is only marked `[x]` when it is fully finished. Update this file in every delivery.

## Design tokens (light theme, matching your screenshots; used from step 1.1)

Values marked * were sampled from the screenshots; the rest are my choices in the same style.

| Token | Value | Use |
|---|---|---|
| `bg` | `#FAFAFC` | page background |
| `surface` | `#FFFFFF` | cards |
| `border` | `#E8E8F0` | card borders, dividers |
| `text` | `#1F2033` | primary text |
| `muted` | `#6B6D85` | secondary text |
| `sidebar` | `#242841` * | sidebar (navy, ref-4) |
| `primary` | `#6458A0` * | main buttons, active nav, links |
| `primary-dark` | `#483D82` * | button hover/pressed |
| `profit` | `#2FB991` | positive P&L text, chart green |
| `profit-tint` | `#C8ECE2` * | profit calendar cells, chart fill |
| `loss` | `#E66B6B` | negative P&L text, chart red |
| `loss-tint` | `#F7BDBB` * | loss calendar cells, chart fill |
| `warn` | `#F59E0B` | open positions, warnings |

Font: Inter. Radius: 12px cards, 8px inputs and buttons. Spacing scale: 4/8/12/16/24/32. A dark theme can come later.

## Layout skeleton

- Sidebar 240px (collapsible to a 64px icon rail): Add trade button, Dashboard, Daily Journal, Trade Log, Reports, Strategies, Notebook (disabled until built), Import, Settings.
- Header 56px: page title, Filters, Date range, Account selector, bell, avatar. Import button and "Last imported" text on the dashboard.
- Content: max-width 1400px, 12-column grid, 16-24px gaps. Mobile: sidebar becomes a bottom tab bar.
- Full dashboard layout is in `docs/FEATURES.md` section C.

## Phase 0: Research and audit
- [x] 0.1 TradeZella features and layouts (`docs/FEATURES.md`)
- [x] 0.2 Layouts and colors from your screenshots
- [x] 0.3 Clone and audit TradePulse (builds; found the Binance import broken)
- [ ] 0.4 Confirm you have permission to reuse the repo (it has no license file)

## Phase 1: Binance import (done first so the restyled screens have real data)
- [x] 1.1 Restore the missing glue in `src/utils/csvParsers.ts` (type errors 19 -> 0, tests 20/21 -> 52/52)
- [x] 1.2 Support the newer Binance Futures export: plain `Time` column, time zone read from the file name `(UTC+3)`
- [x] 1.3 Accept the `.zip` that Binance delivers
- [x] 1.4 Verified with your real export: 465 fills -> 210 trades, 0 open, net -$2.49, win rate 51.4%
- [ ] 1.5 Confirm the trades persist after "Import" (local store and Supabase) and appear on the dashboard

## Phase 2: TradeZella shell
- [ ] 2.1 Light design tokens in `src/index.css`
- [ ] 2.2 Left sidebar navigation replacing the top bar
- [ ] 2.3 Header: Filters, Date range, All accounts, Import button, "Last imported"
- [x] 2.4 Top ticker bar removed; prices now live in a Market Watch dashboard widget (TradeZella has no ticker bar). AdSense removed entirely
- [ ] 2.5 Make Market Watch part of the future "Edit widgets" system (TradeZella-style show/hide/reorder)

## Phase 3: Dashboard
- [ ] 3.1 KPI row: Net P&L, Expectancy, Profit factor gauge, Win % donut, Avg win/loss bar
- [ ] 3.2 Cumulative P&L (green/red area), daily P&L bars, win-% donuts, Journal Score radar
- [ ] 3.3 Calendar with green/red day cells
- [ ] 3.4 Open Positions / Recent Trades tabs

## Phase 4 to 8
- [ ] 4 Trade Log + trade detail · [ ] 5 Daily Journal · [ ] 6 Reports · [ ] 7 Strategies · [ ] 8 Deploy to Vercel

## Later
Trade replay, backtesting (FEATURES section E), AI insights, notebook, prop-firm tracking, dashboard widget editing.
