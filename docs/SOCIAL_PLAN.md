# Friends, sharing and contests: plan

Status: planned, not built. Needs your answer to the question at the bottom.

## What you asked for
Connect with other users like friends, and share trades, contests and the strategies you built, together with how they performed.

## What it requires
Today the app works for one person on one device (or one Supabase account). Sharing needs real accounts, so everything here needs
**Supabase sign-in** and new database tables with row-level security (RLS). It cannot work for signed-out guests.

## Data model (Supabase)
| Table | Purpose |
|---|---|
| `profiles` | public handle (unique username), display name, avatar colour. No email shown to others. |
| `friendships` | requester, addressee, status (pending / accepted / blocked). Accept before anything is visible. |
| `shares` | one row per thing shared: type (trade / strategy / month), owner, a frozen JSON snapshot, visibility (friends / one friend / link), created_at, revoked_at. |
| `contests` | name, rules (metric, start, end), owner, status. |
| `contest_members` | contest, user, joined_at. |
| `contest_entries` | contest, user, period result (P&L %, trades, win rate), source (`csv` / `manual` / `api`), updated_at. |

RLS rules: you read your own rows; you read a friend's `shares` only if the friendship is accepted and the share is not revoked;
contest members read the contest and each other's entries; nobody can read anyone's raw trades, only what was shared.

## Privacy defaults (my proposal)
1. Finding people: by **username or invite link**. No search by email.
2. A share is a **snapshot** taken at the moment you share, so friends do not see later edits, and you can revoke it.
3. **Hide amounts is ON by default**: friends see percent, R-multiple, win rate and profit factor, not dollar figures. You can switch it off per share.
4. Notes, screenshots and psychology fields are **not** included unless you tick them.
5. Blocking removes you from each other's views immediately.

## What a shared strategy contains
Name, description, the pre-trade rules, and its performance (trades, win rate, profit factor, expectancy, equity curve) over the
period you pick. Friends can read it; they cannot edit yours. A "Copy to my strategies" button creates their own copy of the rules only.

## Contests (the hard part)
- Private, invite-only among friends. Ranked by one metric chosen up front (default: % return over the period, so account size does not matter).
- **Trust problem:** results from CSV files or manual entries are self-reported and can be edited. Until Binance API sync (Blueprint
  Phase 9) exists, every entry is labelled "self-reported". Only `api`-sourced entries could be shown as "verified".
  Contest prizes or public rankings should wait for verified data.

## Build order
1. Profiles + friend requests (invite link / username), block, remove friend.
2. Share a trade or a strategy with friends (snapshot, hide-amounts option, revoke), "Shared with me" page.
3. Share a month summary (the new monthly target history can feed this).
4. Friends-only contests with self-reported entries, clearly labelled.
5. Verified contests once Phase 9 (API sync) is done.

## Not testable by me
I cannot run two real accounts against your Supabase from here. I can write the tables, policies and screens and test the logic with
unit tests and a local mock, but the first real two-account test has to be done by you (I will give a short script).
