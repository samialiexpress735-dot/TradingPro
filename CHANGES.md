# TradePulse – updates

Unzip over the repo root (same folder structure).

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
