# TradePulse – updates

Unzip over the repo root (same folder structure).

## Friends and sharing (contests later)
New Friends page (sidebar): choose a handle, add friends by exact handle or invite link, accept / decline / cancel requests, unfriend, block.
Share buttons: Trade Log (people icon), Strategies ("Share with friends"), Monthly targets -> Past targets (people icon per month).
Share dialog: all friends or only chosen ones; "Hide dollar amounts" on by default (friends then see %, R, win rate, profit factor, a % curve).
Shares are frozen snapshots built from an allow-list: notes, screenshots, emotions, mistakes, ids and your account size are never included.
Friends can "Copy rules to my strategies". You can stop sharing at any time.
Without your own Supabase the page explains what to set up and offers a preview with sample friends (nothing stored or sent).
DATABASE: run supabase/social.sql once in your Supabase SQL editor (after supabase-schema.sql). It is safe to run again.
Security: every table has row-level security; creating/accepting friendships and blocking go through functions; strangers cannot be listed;
          blocks are invisible to the blocked person; anonymous visitors get nothing. Tested with 67 checks on a real Postgres.
Not tested: the Supabase client calls against a live project (see docs/SOCIAL_PLAN.md for a 10-minute two-account test).
New files: supabase/social.sql, tests/db/social_rls_test.py, src/lib/social.ts, src/utils/shareSnapshots.ts, tests/shareSnapshots.test.ts,
           src/components/social/FriendsView.tsx, ShareContext.tsx, SharedCard.tsx
Changed:   src/App.tsx, src/components/Navbar.tsx, TradeJournal.tsx, StrategyPlaybook.tsx, MonthlyTargetHistory.tsx, docs/SOCIAL_PLAN.md, docs/BLUEPRINT.md
`npm test`: 77 passing. `npx tsc --noEmit`: clean. `python3 tests/db/social_rls_test.py`: 67 passing.

## IMPORTANT: the app no longer ships another person's Supabase project
Problem: src/lib/supabase.ts contained the original author's Supabase URL and publishable key as the default. Any copy of the app run
         without its own VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY talked to THEIR project: sign-ups, trades, settings (and, in the old
         Binance modal, the typed API key) were stored there, not with you.
Now:     no default project. Without your own keys the app runs locally (data in the browser and on the local server) and cloud sign-in is off.
         Set your own keys in .env (see .env.example) when you are ready for accounts.
Action for you: if you ever ran this app with the old defaults and signed up or typed anything sensitive, treat that data as visible to that
         project's owner. Do not reuse that password anywhere, and never type an exchange API key into any app that is not yours.

## Account size at the start (first-run setup)
Before: every install started at a hidden $25,000. The only way to change the base was to add deposits, which are cash flows, not capital.
Now:    first launch shows "Set up your account": account size = starting capital (not a deposit). It is the base for % return, percent
        monthly targets, position sizing and the equity curve. Presets, typed values (10000, $10,000, 10k, 2.5m), a live preview of the balance,
        and a "just trying it" button for a $25,000 demo account. Later changes: Deposit / Withdraw -> "Change" next to Account size
        (refused if it would push the balance below zero on any past day). Deposits and withdrawals still go in the ledger and do not change it.
        Existing users (custom balance or ledger entries) are never asked.
Storage: your account / the guest profile on the server, plus a browser flag so a failed load can never bring the screen back.
DATABASE (only if you use Supabase): run once (also in supabase-schema.sql):
             ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS account_setup_done BOOLEAN DEFAULT FALSE;
New files: src/utils/accountSetup.ts, src/components/AccountSetupModal.tsx, tests/accountSetup.test.ts
Changed:   src/App.tsx, src/components/DepositWithdrawModal.tsx, src/lib/supabase.ts, server.ts, supabase-schema.sql, data/tradepulse_db.json, docs/BLUEPRINT.md
Verified in a browser: dialog on first launch, validation message, preview, save, still set after reload and in a fresh browser, change later.
`npm test`: 69 passing. `npx tsc --noEmit`: clean.

## Monthly target: one per month, no month switching, "Past targets"
Before: one amount for every month (default $2,500), plus arrows to browse months.
Now:    each month has its own target (dollar or percent). The card always shows the current month. A month without a target says so and offers
        "Set target for <month>". A new "Past targets" button opens a list of every month that has a target, newest first: realized P&L, % of
        target, trade count, win rate and a status (Achieved, Missed, In progress, Upcoming), with a summary of how many past months hit their goal.
        A percent target keeps the capital it was set against, so its dollar amount does not change later.
        P&L counts on the day a trade closed (before: the day it opened).
        Your old single target is NOT carried over (it was often just the $2,500 default). Set this month's target once.
Storage: browser copy (works signed out), plus your account / the guest profile on the server.
DATABASE (only if you use Supabase): run once in the SQL editor (also in supabase-schema.sql):
             ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS monthly_targets JSONB DEFAULT '{}'::jsonb;
        Until then everything else still saves; targets stay in the browser copy.
New files: src/utils/monthlyTargets.ts, src/components/MonthlyTargetHistory.tsx, tests/monthlyTargets.test.ts, docs/SOCIAL_PLAN.md
Changed:   src/components/MonthlyTargetTracker.tsx, src/components/Dashboard.tsx, src/App.tsx, src/lib/supabase.ts, server.ts,
           supabase-schema.sql, docs/BLUEPRINT.md
`npm test`: 66 passing. `npx tsc --noEmit`: clean.

## Restyle pass: Reports and Strategies
Daily Journal needed no change (it already follows the theme).
Reports:    one money format everywhere (sign first, two decimals): was "$-154.5", "+$4,410.3", "+$7". The big title card is now a one-line note,
            because the header already shows "Reports".
Strategies: profit factor shows "∞" for a setup with no losing trades (it showed "99"); net P&L uses the same format as the rest.
Changed:    src/components/AnalyticsView.tsx, src/components/StrategyPlaybook.tsx, docs/BLUEPRINT.md
`npm test`: 60 passing. `npx tsc --noEmit`: clean.

## Trade Log: imported trades stop pretending to be reviewed
Problem: every imported trade was shown as "Disciplined", "Followed Plan", rated 3/5, with a stop loss and target equal to the entry price,
         and 0R. None of that is in a broker export. It also made Reports say "Flawless execution!".
Now:     new optional field `reviewed` on Trade. Importers set it to false. Saving a trade in the trade form sets it to true.
         Unreviewed trades show: stop/target "Not set", R "—" ("no stop set"), emotion "Not reviewed", rating "Not rated".
         Avg R ignores them. Discipline metrics, the leak card and the psychology breakdown ignore them. Reports says
         "nothing to judge yet" instead of "Flawless execution".
Also:    Expectancy no longer shows "+$-0.01" when negative.
DATABASE (only if you use Supabase): run this once in the SQL editor. It is also in supabase-schema.sql.
             ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS reviewed BOOLEAN DEFAULT TRUE;
         Until you run it, saving still works (the app retries without the flag) but imports come back marked as reviewed after a reload from the cloud.
Note:    trades you imported BEFORE this update have no flag, so they are treated as reviewed. Delete and re-import them to get the new behavior.
Changed: src/types/trade.ts, src/utils/tradeFactory.ts, src/utils/csvParsers.ts, src/utils/calculations.ts, src/lib/supabase.ts,
         supabase-schema.sql, src/components/TradeModal.tsx, src/components/TradeJournal.tsx, src/components/AnalyticsView.tsx,
         src/components/DisciplineLeakCard.tsx, tests/importers.test.ts, docs/BLUEPRINT.md
`npm test`: 60 passing. `npx tsc --noEmit`: clean.

## Calendar and Open positions / Recent trades tabs (TradeZella style)
Calendar: day cells are filled solid green (profit) or red (loss), whatever the size of the day, with the day number top right, the P&L in the
          middle and "N trades" under it. Out-of-month days are faded, weekday labels are plain. Cells with trades can be opened with the keyboard.
          Month P&L, green/red day counts and the day-detail popup are unchanged.
Tabs:     the "Recent Executions" list is now a card with two tabs: Open positions (trades logged without an exit) and Recent trades
          (last 8 closed: close date, symbol with L/S tag, net P&L). A link below goes to the Trade Log. The empty state for new users is kept.
New file: src/components/dashboard/TradesTabs.tsx
Changed:  src/components/CalendarHeatmap.tsx, src/components/Dashboard.tsx, docs/BLUEPRINT.md
Checked with the real Binance export: calendar shows Dec 1 (+$0.03, 1 trade), Dec 3 (-$0.15, 4 trades), Dec 4 (+$0.15, 5 trades).
`npm test`: 58 passing. `npx tsc --noEmit`: clean.

## Binance modal: no more fake "API sync"
Before: the API tab saved only the key text to Supabase, then showed "Background sync is enabled". Nothing in the app used the key. The modal also
        claimed the key was "Encrypted" and imported new-format files 3 hours off (it never received the time zone from the file name).
Now:    the API tab says automatic sync is not available yet and points to the CSV tab; no API key is requested, saved or loaded
        (App.tsx no longer loads one). The modal passes the zone from the file name `(UTC+3)` to the parser, accepts .zip in the file
        picker, and its wording is accurate. Buttons say "Import Binance" instead of "Sync Binance".
Note:   the stored column `binance_api_key` is left in the database schema; it is simply no longer written.
Verified in a browser with the real export: 210 trades, net -$2.49, still present after a reload (signed-out mode).
Changed: src/components/BinanceSyncModal.tsx, src/utils/binanceParser.ts, src/App.tsx, src/components/Dashboard.tsx,
         src/components/TradeJournal.tsx, README.md, tests/importers.test.ts, docs/BLUEPRINT.md
`npm test`: 58 passing. `npx tsc --noEmit`: clean.

## Dashboard rework (TradeZella layout): KPI row, Journal Score, P&L charts, date range
New KPI row: Net P&L (with closed-trade count), Trade expectancy, Profit factor (green/red gauge), Win % (donut), Avg win/loss (split bar).
         Max drawdown, streak, best/worst trade and day win % moved into one quiet strip under it (nothing was removed).
New charts (plain SVG, no new dependency): Journal Score radar, Daily net cumulative P&L (green above zero, red below), Net daily P&L bars.
         They draw at real container width so labels stay readable, and show values on hover.
New date range selector (All time, This month, Last 30/90 days, Year to date). It drives the KPI row and these charts;
         the equity curve, calendar and recent executions are unchanged. A trade counts on the day it closed.
Journal Score = average of Win %, Avg win/loss (2.0+ = 100) and Profit factor (2.0+ = 100). Our own formula: TradeZella's is not public.
Removed: the "Dashboard / LIVE" heading inside the page (the header already shows the page title).
New files:  src/components/dashboard/DashboardCharts.tsx, src/components/dashboard/KpiRow.tsx, src/utils/dashboardMetrics.ts,
            tests/dashboardMetrics.test.ts
Changed:    src/components/Dashboard.tsx, docs/BLUEPRINT.md
`npm test`: 57 passing. `npx tsc --noEmit`: clean.

## TradeZella shell: left sidebar, purple theme
Sidebar: the top navigation is now a navy left sidebar with an "Add trade" button. Labels follow TradeZella: Daily Journal (daily review),
         Trade Log (journal), Reports (analytics), Strategies (playbook); Tools group: Risk Sizer, Pre-trade Checklist, Market News.
         Tab ids and all page logic are unchanged. Below 1024px the old menu panel is used.
Theme:   brand colors changed in src/index.css only (components use tokens): purple brand, soft grey canvas, teal-green profit, coral loss.
         Dark mode keeps working. Added --sidebar tokens.
Header:  slim bar with page title and the existing balance / theme / install / account controls. The page's own "Dashboard" heading
         still shows below it; it is reworked with the dashboard in Phase 3.
Changed: src/components/Navbar.tsx, src/index.css, src/App.tsx, docs/BLUEPRINT.md

## Ticker bar -> Market Watch widget, AdSense removed
Ticker:  the top price bar (MarketPulseBar) is gone from App.tsx. New src/components/MarketWatchWidget.tsx on the dashboard shows the
         same prices as a card. TradeZella has no ticker bar; its dashboard is made of widgets.
Honest prices: when Binance can't be reached the server used to send hard-coded reference numbers that the UI showed as live.
         server.ts now marks them `live: false` and the widget shows "Live prices are unavailable" instead.
AdSense: removed the banner component, the AdSense script in index.html, the /ads.txt route and public/ads.txt, the AdSense state and
         props in App.tsx / Dashboard.tsx, and the seed settings. These all carried the ORIGINAL author's publisher id
         (pub-1549023438906458); a deployment would have served ads for that account and published its ads.txt.
Search Console: removed the original author's google-site-verification token (index.html, server.ts, App.tsx, seed data). Left in
         place it lets that account verify ownership of your domain in Google Search Console.
Changed: src/App.tsx, src/components/Dashboard.tsx, index.html, server.ts, data/tradepulse_db.json
New:     src/components/MarketWatchWidget.tsx
Deleted: src/components/AdSenseBanner.tsx, public/ads.txt
Unused:  src/components/MarketPulseBar.tsx is no longer rendered (its types are still imported); safe to delete later.

## Fix: Binance CSV import (and support for Binance's newer Futures export)
Before: `CsvImportModal` and the tests expected an importer API that `csvParsers.ts` did not have (19 type errors, 1 failing
        test file), so Binance files were not routed to the Binance engine.
Now:    `parseBrokerCsv(text, existing, mapping?, { binanceTimezone, fileName })` detects Binance exports and returns
        `binance`, `formatLabel` and `error`; ThinkorSwim executions and TradingView entry/exit rows are paired; unreadable rows are
        skipped with a warning instead of being filled with invented values; `inferAssetClass` and `normalizeDate` are stricter
        (an unreadable date is "" instead of today).
New:    Binance Futures exports with a plain `Time` column are recognized. The time zone is read from the file name, e.g. `(UTC+3)`;
        without it times are assumed UTC and a warning says so.
New:    `.zip` uploads (as Binance delivers them) are unpacked in the browser (`fflate`).
Changed: src/utils/csvParsers.ts, src/utils/binanceCsv.ts, src/utils/csvCore.ts, src/components/CsvImportModal.tsx, package.json,
         tests/importers.test.ts, tests/fixtures/futures_time_column.csv
Run `npm install --legacy-peer-deps` (the original dependency set has a peer conflict under npm).
Checked with a real export: 465 fills -> 210 trades, net -$2.49, win rate 51.4%. `npm test`: 52 passing. `npx tsc --noEmit`: clean.


## Deposits & withdrawals are now cash flows, not performance
Before: a deposit rewrote startingBalance, so the whole curve shifted, past returns changed, the chart showed nothing
and deleting a transaction left the balance untouched.
Now:    startingBalance is only the capital the account began with. Deposits/withdrawals are a ledger applied on their own date.
          account balance = startingBalance + net deposits/withdrawals + realized trading P&L
- Chart:    the curve is untouched before the date, then steps up/down; a ▲ (deposit) / ▼ (withdrawal) marker with a tooltip
            ("Deposit +$5,000"); a dashed step line shows the capital in the account.
- Views:    Equity = real balance with steps and markers. P&L = pure trading result, no cash flows at all.
- Excluded: the drawdown peak moves with every cash flow (a withdrawal is not a drawdown, a deposit is not a new high).
            Net P&L, win rate, expectancy etc. are computed from trades only and are unchanged.
- Return %: time-weighted (each stretch between cash flows is measured on the equity it started with, then chained), so
            adding or removing cash never rewrites past returns. With no cash flows it is exactly P&L / starting balance.
- Delete:   removing a transaction removes its step and its effect on the balance together.
- Date:     the modal has a date field (today by default, no future dates). Withdrawals are validated against the balance
            on that date and at every later point, so a back-dated withdrawal cannot push the curve below $0.
- Existing data is migrated automatically on first load (no SQL needed): entries saved by the old model are flagged and
  their net amount is taken back out of startingBalance, so today's balance is unchanged but the history is now correct.
  Old transactions that were already deleted could not be reversed (that was the bug) and stay in the starting capital.
New:      src/utils/capitalLedger.ts, tests/equityCurve.test.ts
Changed:  src/utils/calculations.ts (generateEquityCurve), src/types/trade.ts, src/App.tsx, src/components/EquityChart.tsx,
          src/components/DepositWithdrawModal.tsx, src/components/Dashboard.tsx (monthly % target uses capital incl. deposits)
No database or API changes.

## Follow-ups to the cash-flow work
- Edit a transaction: pencil on each ledger row loads it into the form; saving replaces it in place. Editing without
  changing the day keeps its original timestamp, so its place among that day's trades holds.
- One guard for every ledger change (add / edit / delete): a change that would leave the balance below $0 is rejected with
  a message, e.g. deleting the deposit a later withdrawal was paid from. Losses from trading alone never block a change.
- Trades are ordered by when they CLOSED (exit date/time), in both the equity curve and calculateStats (drawdown, streaks),
  so a deposit made while a trade is open lands on the correct side of it. Before, ordering used entry time.
  Note: this can change max drawdown and streaks for accounts with overlapping trades - the new numbers are the correct ones.
- Chart: Trades / Time toggle. Trades (default) = one evenly spaced slot per trade or cash flow. Time = spaced by when each
  happened, with date labels, so gaps show as gaps. Time is disabled when all points share one instant (CSV imports with
  no times). Hover now finds the nearest point to the cursor instead of fixed-width columns.
Changed:  src/utils/calculations.ts (tradeRealizedTime, validateCapitalChange), src/App.tsx, src/components/EquityChart.tsx,
          src/components/DepositWithdrawModal.tsx, tests/equityCurve.test.ts

## Fix: "The news API is not available on this deployment"
New:      api/news/feed.ts   (Vercel serverless function for GET /api/news/feed)
Changed:  server.ts          (now reuses api/news/feed.ts instead of its own copy)
Changed:  vercel.json        (/api/* is no longer rewritten to index.html)
After deploying, open https://YOUR-SITE/api/news/feed - it should return JSON.

## Earlier changes
Changed:  src/App.tsx, src/lib/supabase.ts, src/components/TradeJournal.tsx, src/components/Navbar.tsx
New:      src/utils/tradeStore.ts, src/components/ConfirmDialog.tsx, src/components/Toast.tsx, src/hooks/useNewsBadge.ts

No database changes are needed.

## UI redesign: "Slate & Indigo"
Look:     src/index.css (new design tokens + Geist / Geist Mono fonts), index.html, vite.config.ts, src/hooks/useTheme.ts
Nav:      src/components/Navbar.tsx - one slim bar, 7 tabs grouped into Dashboard / Journal / Insights / Tools dropdowns;
          balance chip, Log Trade, theme, account, and a "More" menu (demo data / clear trades). Mobile uses a slide-down menu.
Layout:   src/App.tsx + MarketPulseBar (container widened to 1440px), src/components/Dashboard.tsx (grid layout, nav-duplicate buttons removed),
          EquityChart.tsx (chart fills its card), DisciplineLeakCard.tsx (container queries)
Polish:   UserMenu, PWAInstallButton, ThemeToggle (unified 36px controls); StrategyPlaybook / SocialTradeCardModal / MarketNewsView / MarketPulseBar (old brown colors replaced)
Removed: AdSense banner from the Dashboard (the AdSense script and Search Console tag in index.html are kept so site verification still works).
No database or API changes.
