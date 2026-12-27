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
- [x] 1.5 Real export imported through the Binance modal, saved, and still there after a page reload (210 trades on the dashboard). Tested signed-out (browser storage)
- [~] 1.5b Same check while signed in with Supabase: needs your Supabase project, not tested
- [x] 1.6 Binance modal made honest: the "API sync" tab is now a "not available yet" notice, no key is asked for or saved, text no longer claims encryption or background sync; modal passes the file's time zone; file picker accepts .zip

## Phase 2: TradeZella shell
- [x] 2.1 TradeZella-style tokens in `src/index.css` (purple brand `#6458A0`, navy sidebar `#242841`, teal-green profit, coral loss; dark mode kept)
- [x] 2.2 Left sidebar (Dashboard, Daily Journal, Trade Log, Reports, Strategies + Tools) replacing the top bar; mobile keeps a menu panel
- [x] 2.3 Slim header with page title, balance, theme, install, account menu
- [x] 2.3b Date range selector (All time, This month, Last 30/90 days, Year to date) on the dashboard; it drives the KPI row and the P&L charts
- [ ] 2.3c Account selector, symbol/strategy filters and "Last imported" text: the app has no account concept and does not store an import time yet
- [x] 2.4 Top ticker bar removed; prices now live in a Market Watch dashboard widget (TradeZella has no ticker bar). AdSense removed entirely
- [ ] 2.5 Make Market Watch part of the future "Edit widgets" system (TradeZella-style show/hide/reorder)

## Phase 3: Dashboard
- [x] 3.1 KPI row: Net P&L (with trade count), Expectancy, Profit factor gauge, Win % donut, Avg win/loss bar; plus a strip with Day win %, Max drawdown, Streak, Best/Worst trade
- [x] 3.2 Journal Score radar, Daily net cumulative P&L (green/red area), Net daily P&L bars (all with hover values)
- [x] 3.3 Calendar restyled: green/red filled day cells with P&L and trade count, day number top right, plain weekday labels; click a day for its trades (unchanged)
- [x] 3.4 Open positions | Recent trades tabs (replaces the Recent Executions list; the empty state with Log Trade / Import Binance / Load Sample Data is kept)

## Phase 4: Trade Log
- [x] 4.1 Trade table, search, filters, sorting, export: already in the app, now in the new theme
- [x] 4.2 Imported trades no longer show invented journal data: stop/target "Not set", R "—", emotion "Not reviewed", rating "Not rated"; Avg R ignores them; discipline and psychology reports ignore them until you review a trade (needs the `reviewed` column, see CHANGES.md)
- [x] 4.3 Trade detail: the expandable row (notes, stop, target, size, fees, rule adherence, rating) is kept; editing a trade marks it reviewed
- [ ] 4.4 Chart with entry/exit markers: needs price history (a market-data source), not planned yet

## Phase 5 to 7: Restyle of the other pages
- [x] 5 Daily Journal: already matches the new theme; no change needed (prep + end-of-day review, date picker, archive)
- [x] 6 Reports: money shown one way everywhere (+$4,410.30, -$154.50), page header slimmed to a one-line note
- [x] 7 Strategies: profit factor shows ∞ instead of 99 when a setup has no losing trades; net P&L formatted like the rest

## Phase 8: Ship
- [ ] 8 Deploy to Vercel with Supabase env vars, smoke test (needs your Vercel and Supabase accounts)

## Phase 10: Monthly targets (requested)
- [x] 10.1 One target per month (dollar or percent); percent targets freeze the capital they were set against
- [x] 10.2 Month switching removed from the card; it always shows the current month
- [x] 10.3 "Past targets" button: every month with a target, newest first, with P&L, progress and Achieved / Missed / In progress
- [~] 10.4 Needs `monthly_targets` column in Supabase (see CHANGES.md); works without it via browser storage

## Phase 10b: Account size at the start (requested)
- [x] 10b.1 First-run "Set up your account": account size = starting capital, not a deposit; presets, typed values like `10k`, live balance preview
- [x] 10b.2 "Change" link in Deposit / Withdraw to edit the account size later (blocked if it would push any past day below zero)
- [x] 10b.3 Existing users are never asked (anyone with a custom balance or ledger entries counts as set up)
- [x] 10b.4 Removed the built-in third-party Supabase project (see CHANGES.md)

## Phase 11: Friends and sharing (requested, see `docs/SOCIAL_PLAN.md`)
- [x] 11.1 Profiles, friend requests (handle or invite link), accept / decline, unfriend, block
- [x] 11.2 Share trades and strategies with their performance; Shared with me; My shares; stop sharing; copy a friend's strategy rules
- [x] 11.3 Share a month (from Past targets)
- [x] 11.4 Database rules tested on a real Postgres (67 checks)
- [~] 11.5 Live two-account test on your own Supabase (checklist in SOCIAL_PLAN.md): needs you
- [ ] 11.6 Contests (later, after verified Binance sync)

## Phase 9: Real Binance sync (agreed: after Phase 3/4 are done)
- [ ] 9.1 Server endpoint that reads trades with a read-only API key (signed requests, per-symbol time windows)
- [ ] 9.2 Keys used for one sync and not stored (storing would need encryption at rest)
- [ ] 9.3 "Sync now" button feeding the existing pairing code

## Later
Trade replay, backtesting (FEATURES section E), AI insights, notebook, prop-firm tracking, dashboard widget editing.
