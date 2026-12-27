"""
Tests the friends/sharing database rules (supabase/social.sql) against a REAL Postgres, with simulated users.
Run:  pip install pgserver psycopg2-binary  &&  python3 tests/db/social_rls_test.py
It stubs Supabase's `auth` schema and roles, loads social.sql (twice, to prove it can be re-run), then tries to break it.
"""
import json, os, sys, tempfile, uuid
import psycopg2, pgserver

SQL = os.path.join(os.path.dirname(__file__), '..', '..', 'supabase', 'social.sql')
srv = pgserver.get_server(tempfile.mkdtemp(prefix='social_rls_'), cleanup_mode='stop')
URI = srv.get_uri()

STUB = """
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase gives these roles broad default privileges; RLS and our revokes are what restrict them.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated, public;
"""

def admin(sql):
    c = psycopg2.connect(URI); c.autocommit = True
    cur = c.cursor(); cur.execute(sql); c.close()

admin(STUB)
admin(open(SQL).read())
admin(open(SQL).read())  # running it again must not fail

passed = failed = 0
def check(name, ok, detail=''):
    global passed, failed
    if ok: passed += 1; print(f'  ok   - {name}')
    else: failed += 1; print(f'  FAIL - {name} {detail}')

def run(uid, sql, params=None, role='authenticated'):
    """Run one statement as a user. Returns (rows|None, error|None)."""
    c = psycopg2.connect(URI); cur = c.cursor()
    try:
        cur.execute(f'set local role {role}')
        cur.execute("select set_config('request.jwt.claim.sub', %s, true)", (uid or '',))
        cur.execute(sql, params)
        rows = cur.fetchall() if cur.description else None
        c.commit(); return rows, None
    except psycopg2.Error as e:
        c.rollback(); return None, str(e).strip().split('\n')[0]
    finally:
        c.close()

def ok(uid, sql, params=None, role='authenticated'):
    rows, err = run(uid, sql, params, role)
    if err: raise RuntimeError(f'unexpected error: {err}\n  {sql}')
    return rows

A, B, C, D = (str(uuid.uuid4()) for _ in range(4))
for u in (A, B, C, D):
    admin(f"insert into auth.users (id) values ('{u}')")

print('profiles')
for uid, h, n in ((A, 'alice', 'Alice'), (B, 'bob', 'Bob'), (C, 'carol', 'Carol'), (D, 'dave', 'Dave')):
    ok(uid, 'insert into profiles (id, handle, display_name) values (%s,%s,%s)', (uid, h, n))
check('four users created their profile', ok(A, 'select count(*) from profiles')[0][0] == 1)
for bad in ('ab', 'Alice2', 'has space', 'x' * 21, 'bad-dash', ''):
    _, err = run(A, "update profiles set handle = %s where id = %s", (bad, A))
    check(f'handle {bad!r} rejected', err is not None)
_, err = run(B, 'update profiles set handle = %s where id = %s', ('alice', B))
check('duplicate handle rejected', err is not None)
_, err = run(B, 'insert into profiles (id, handle, display_name) values (%s,%s,%s)', (str(uuid.uuid4()), 'ghost', 'Ghost'))
check('cannot create a profile for someone else', err is not None)
rows = ok(B, "update profiles set display_name = 'HACKED' where id = %s returning id", (A,))
check("cannot edit someone else's profile", rows == [])

print('finding people')
check('strangers are not listable', ok(A, 'select count(*) from profiles')[0][0] == 1)
check('exact handle finds bob', [r[1] for r in ok(A, "select * from find_profile_by_handle('BOB ')")] == ['bob'])
check('partial handle finds nothing', ok(A, "select * from find_profile_by_handle('bo')") == [])
check('looking up yourself finds nothing', ok(A, "select * from find_profile_by_handle('alice')") == [])

print('friend requests')
check('alice -> bob: sent', ok(A, "select send_friend_request('bob')")[0][0] == 'sent')
check('again: already_sent', ok(A, "select send_friend_request('bob')")[0][0] == 'already_sent')
_, err = run(A, "insert into friendships (requester, addressee, status) values (%s,%s,'accepted')", (A, C))
check('cannot insert a friendship directly (even accepted)', err is not None)
_, err = run(A, "update friendships set status = 'accepted' where requester = %s", (A,))
check('cannot accept your own request by editing the table', err is not None)
_, err = run(A, "select respond_friend_request(id, true) from friendships where requester = %s", (A,))
check('requester cannot accept via the function either', err is not None)
check('bob sees the request', ok(B, "select status from friendships") == [('pending',)])
check('carol sees nothing', ok(C, 'select count(*) from friendships')[0][0] == 0)
check('carol cannot see alice or bob', ok(C, 'select count(*) from profiles')[0][0] == 1)
check('bob can now see alice (pending)', sorted(r[0] for r in ok(B, 'select handle from profiles')) == ['alice', 'bob'])
rid = ok(B, 'select id from friendships')[0][0]
ok(B, 'select respond_friend_request(%s, true)', (rid,))
check('accepted', ok(A, 'select status from friendships') == [('accepted',)])
check('request to existing friend: already_friends', ok(B, "select send_friend_request('alice')")[0][0] == 'already_friends')
check('mutual requests auto-accept', ok(C, "select send_friend_request('alice')")[0][0] == 'sent' and ok(A, "select send_friend_request('carol')")[0][0] == 'accepted')
for who, tgt in ((A, 'alice'), (A, 'nobody'), (A, 'dave')):
    pass
_, err = run(A, "select send_friend_request('nobody')")
_, err2 = run(A, "select send_friend_request('alice')")
check('unknown handle and own handle give the same generic error', err == err2 and err is not None, f'{err!r} vs {err2!r}')
ok(D, "select send_friend_request('alice')")
rid_d = ok(A, "select id from friendships where requester = %s", (D,))[0][0]
ok(A, 'select respond_friend_request(%s, false)', (rid_d,))
check('declined request disappears', ok(A, "select count(*) from friendships where requester = %s", (D,))[0][0] == 0)

print('sharing')
snap = json.dumps({'symbol': 'BTCUSDT', 'returnPct': 1.2})
s_all = ok(A, "insert into shares (owner, kind, title, payload) values (%s,'trade','BTC long',%s) returning id", (A, snap))[0][0]
check('owner sees own share', ok(A, 'select count(*) from shares')[0][0] == 1)
check('bob (friend) sees it', ok(B, 'select count(*) from shares')[0][0] == 1)
check('carol (friend) sees it', ok(C, 'select count(*) from shares')[0][0] == 1)
check('dave (stranger) does not', ok(D, 'select count(*) from shares')[0][0] == 0)
s_sel = ok(A, "insert into shares (owner, kind, title, payload, audience) values (%s,'strategy','Breakout',%s,'selected') returning id", (A, snap))[0][0]
check('selected share: nobody sees it before recipients are added', ok(B, "select count(*) from shares where id = %s", (s_sel,))[0][0] == 0)
ok(A, 'insert into share_recipients values (%s,%s)', (s_sel, B))
check('selected share: bob sees it', ok(B, "select count(*) from shares where id = %s", (s_sel,))[0][0] == 1)
check('selected share: carol does not', ok(C, "select count(*) from shares where id = %s", (s_sel,))[0][0] == 0)
_, err = run(A, 'insert into share_recipients values (%s,%s)', (s_sel, D))
check('cannot add a non-friend as recipient', err is not None)
_, err = run(B, 'insert into share_recipients values (%s,%s)', (s_sel, C))
check("cannot add recipients to someone else's share", err is not None)
check('bob cannot see the recipient list of the share', ok(B, 'select count(*) from share_recipients where share_id = %s', (s_sel,))[0][0] == 1)  # only his own row
check('alice sees the recipient list', ok(A, 'select count(*) from share_recipients where share_id = %s', (s_sel,))[0][0] == 1)
_, err = run(B, "insert into shares (owner, kind, title, payload) values (%s,'trade','fake',%s)", (A, snap))
check('cannot create a share in someone elses name', err is not None)
_, err = run(B, "update shares set title = 'tampered' where id = %s", (s_all,))
check("cannot edit someone else's share", err is not None)
check("cannot delete someone else's share", ok(B, 'delete from shares where id = %s returning id', (s_all,)) == [])
_, err = run(A, "update shares set payload = '{}'::jsonb where id = %s", (s_all,))
check('owner cannot rewrite a snapshot either', err is not None)
_, err = run(A, "insert into shares (owner, kind, title, payload) values (%s,'trade','big',%s)", (A, json.dumps({'x': 'y' * 70000})))
check('oversized payload rejected', err is not None)
_, err = run(A, "insert into shares (owner, kind, title, payload) values (%s,'wallet','x',%s)", (A, snap))
check('unknown kind rejected', err is not None)

print('revoking and unfriending')
ok(A, 'select revoke_share(%s)', (s_all,))
check('revoked: bob no longer sees it', ok(B, 'select count(*) from shares where id = %s', (s_all,))[0][0] == 0)
check('revoked: owner still sees it', ok(A, 'select revoked_at is not null from shares where id = %s', (s_all,)) == [(True,)])
_, err = run(B, 'select revoke_share(%s)', (s_sel,))
check("bob cannot revoke alice's share", err is not None)
frid = ok(B, 'select id from friendships where requester = %s and addressee = %s', (A, B))[0][0]
ok(B, 'delete from friendships where id = %s', (frid,))
check('after unfriending bob cannot see alice shares', ok(B, "select count(*) from shares where owner = %s", (A,))[0][0] == 0)
check('after unfriending bob cannot see alice profile', ok(B, "select count(*) from profiles where id = %s", (A,))[0][0] == 0)
check('carol is unaffected', ok(C, 'select count(*) from shares where id = %s', (s_sel,))[0][0] == 0 and ok(C, 'select count(*) from profiles where id = %s', (A,))[0][0] == 1)

print('blocking')
ok(A, "insert into shares (owner, kind, title, payload) values (%s,'month','Dec',%s)", (A, snap))
check('carol sees alice shares before the block', ok(C, 'select count(*) from shares where owner = %s', (A,))[0][0] >= 1)
ok(A, 'select block_user(%s)', (C,))
check('block removes the friendship', ok(A, 'select count(*) from friendships')[0][0] == 0)
check('blocked user no longer sees the shares', ok(C, 'select count(*) from shares where owner = %s', (A,))[0][0] == 0)
check('blocked user cannot find the blocker', ok(C, "select * from find_profile_by_handle('alice')") == [])
_, errb = run(C, "select send_friend_request('alice')")
check('blocked user cannot send a request (generic error)', errb is not None)
check('blocked user cannot see the block', ok(C, 'select count(*) from blocks')[0][0] == 0)
check('blocker sees her block list', ok(A, 'select count(*) from blocks')[0][0] == 1)
check('blocker can still see the blocked profile (to show the name)', ok(A, "select count(*) from profiles where id = %s", (C,))[0][0] == 1)
check('blocked user cannot see the blocker profile', ok(C, "select count(*) from profiles where id = %s", (A,))[0][0] == 0)
_, errc = run(A, "select send_friend_request('carol')")
check('blocker cannot request a blocked user either', errc is not None)
ok(A, 'select unblock_user(%s)', (C,))
check('after unblocking a request works again', ok(A, "select send_friend_request('carol')")[0][0] == 'sent')

print('anonymous visitors')
for q in ('select * from profiles', 'select * from shares', 'select * from friendships'):
    _, err = run(None, q, role='anon')
    check(f'anon: {q} denied', err is not None and 'permission denied' in err)
_, err = run(None, "select send_friend_request('alice')", role='anon')
check('anon cannot call the actions', err is not None and 'permission denied' in err)
check('signed-in role without a user id gets nothing', ok(None, "select * from find_profile_by_handle('bob')") == [])

print(f'\n{passed} passed, {failed} failed')
srv.cleanup()
sys.exit(1 if failed else 0)
