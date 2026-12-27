# Friends and sharing

Status: **built** (friends, requests, blocking, sharing trades / strategies / months, shared-with-me, revoke). **Contests are not built** (agreed: later).

## How it works now
- Needs your own Supabase project. Run `supabase-schema.sql`, then `supabase/social.sql`, put your keys in `.env`, sign up, open **Friends**.
- Pick a handle. Add friends by exact handle or by your invite link (`/?friend=your_handle`). They must accept. Nobody can browse or search users.
- Share a **trade** (Trade Log, people icon), a **strategy** (Strategies, "Share with friends") or a **month** (Monthly targets, Past targets, people icon).
- You choose all friends or only some. **Hide dollar amounts is on by default**: friends see %, R-multiple, win rate, profit factor and a % return curve.
- A share is a frozen snapshot you can stop sharing at any time. Friends can copy a strategy's rules into their own list.
- Never included, even with amounts shown: notes, screenshots, emotions, mistakes, ids, your account size.
- "Preview with sample friends" (Friends page, shown when Supabase is not set up) lets you see every screen with made-up friends. Nothing is stored or sent.

## What was tested, and what was not
| Part | How it was checked |
|---|---|
| Database rules (who can see/do what) | `python3 tests/db/social_rls_test.py`: 67 checks on a real Postgres with simulated users (alice, bob, carol, dave, anonymous). Covers strangers, requests, accepting, unfriending, blocking, revoking, selected-friends shares, forged shares, edits, oversize data. |
| What a share contains | `tests/shareSnapshots.test.ts`: proves a hidden share contains no amounts, size, prices, notes or ids. |
| Screens and flows | Browser run in preview mode: add friend, accept, validation, share a trade to a chosen friend, share a strategy, copy a friend's strategy, revoke. |
| The client code that talks to Supabase (`src/lib/social.ts`) | Type-checked only. **Not run against a live Supabase**, because this environment cannot reach one. |

## Your first real test (10 minutes, two accounts)
1. Run both SQL files in your Supabase project. Add your keys to `.env`. Start the app.
2. Account A (normal window): sign up, Friends, choose handle `anna_test`.
3. Account B (private window): sign up, choose handle `ben_test`.
4. B sends a request to `anna_test`. A accepts it under "Requests for you".
5. A shares a trade with amounts hidden. B opens "Shared with me": it should show return % and R, no dollars.
6. A shares a strategy to "Only friends I pick" and picks nobody: the Share button must stay disabled.
7. A stops sharing the trade: it must disappear from B after a refresh.
8. B blocks A: A must not be able to find B or send a request.
If any step fails, send me the message you see.

## Known limits
- No notifications: friends see new requests and shares when they open the page.
- Request spam is limited to 50 pending per person; there is no report button yet.
- Contests need verified results (Binance sync, Blueprint phase 9) to be fair. Planned after that.
