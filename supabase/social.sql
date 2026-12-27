-- TradePulse: friends and sharing (run once in the Supabase SQL editor, after supabase-schema.sql).
-- Safe to run again. Every table has row-level security; clients can only do what the policies and functions below allow.
-- Requires Supabase Auth (auth.users, auth.uid()).

-- ============================================================================================ tables
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  handle       text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at   timestamptz not null default now()
);

create table if not exists public.friendships (
  id          uuid primary key default gen_random_uuid(),
  requester   uuid not null references public.profiles(id) on delete cascade,
  addressee   uuid not null references public.profiles(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  responded_at timestamptz,
  check (requester <> addressee)
);
-- one row per pair, whichever way round the request went
create unique index if not exists friendships_pair_idx on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx on public.friendships (addressee);

-- Blocks are private to the person who blocked: the other side can never see that it exists.
create table if not exists public.blocks (
  blocker    uuid not null references public.profiles(id) on delete cascade,
  blocked    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- A share is a frozen snapshot. Later edits to your trades do not change it.
create table if not exists public.shares (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('trade', 'strategy', 'month')),
  title        text not null check (char_length(title) between 1 and 120),
  payload      jsonb not null check (pg_column_size(payload) < 65536),
  hide_amounts boolean not null default true,
  audience     text not null default 'friends' check (audience in ('friends', 'selected')),
  created_at   timestamptz not null default now(),
  revoked_at   timestamptz
);
create index if not exists shares_owner_idx on public.shares (owner, created_at desc);

create table if not exists public.share_recipients (
  share_id uuid not null references public.shares(id) on delete cascade,
  friend   uuid not null references public.profiles(id) on delete cascade,
  primary key (share_id, friend)
);
create index if not exists share_recipients_friend_idx on public.share_recipients (friend);

-- ============================================================================================ helper functions
-- security definer = they read the tables without RLS, so policies can use them without recursion.
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted' and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.owns_share(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shares where id = sid and owner = auth.uid());
$$;

create or replace function public.is_share_recipient(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.share_recipients where share_id = sid and friend = uid);
$$;

-- ============================================================================================ row-level security
alter table public.profiles         enable row level security;
alter table public.friendships      enable row level security;
alter table public.blocks           enable row level security;
alter table public.shares           enable row level security;
alter table public.share_recipients enable row level security;

-- profiles: you see yourself and people you have a (pending or accepted) friendship with. Strangers are not listable.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from public.friendships f where (f.requester = auth.uid() and f.addressee = profiles.id) or (f.addressee = auth.uid() and f.requester = profiles.id))
  or exists (select 1 from public.blocks b where b.blocker = auth.uid() and b.blocked = profiles.id)  -- so your block list can show names
);
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- friendships: read your own; create/accept ONLY through the functions below; either side can remove (unfriend, cancel, decline)
drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships for select to authenticated using (requester = auth.uid() or addressee = auth.uid());
drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships for delete to authenticated using (requester = auth.uid() or addressee = auth.uid());

-- blocks: only the blocker can see or change them (the functions below also clean up the friendship)
drop policy if exists blocks_select on public.blocks;
create policy blocks_select on public.blocks for select to authenticated using (blocker = auth.uid());

-- shares: owner sees all of theirs; a friend sees it only if accepted friends, not revoked, and it is for all friends or for them
drop policy if exists shares_select on public.shares;
create policy shares_select on public.shares for select to authenticated using (
  owner = auth.uid()
  or (revoked_at is null and public.are_friends(owner, auth.uid()) and (audience = 'friends' or public.is_share_recipient(id, auth.uid())))
);
drop policy if exists shares_insert on public.shares;
create policy shares_insert on public.shares for insert to authenticated with check (owner = auth.uid() and revoked_at is null);
drop policy if exists shares_delete on public.shares;
create policy shares_delete on public.shares for delete to authenticated using (owner = auth.uid());
-- no UPDATE policy: a snapshot cannot be edited after the fact. Use revoke_share().

drop policy if exists share_recipients_select on public.share_recipients;
create policy share_recipients_select on public.share_recipients for select to authenticated using (friend = auth.uid() or public.owns_share(share_id));
drop policy if exists share_recipients_insert on public.share_recipients;
create policy share_recipients_insert on public.share_recipients for insert to authenticated with check (public.owns_share(share_id) and public.are_friends(auth.uid(), friend));
drop policy if exists share_recipients_delete on public.share_recipients;
create policy share_recipients_delete on public.share_recipients for delete to authenticated using (public.owns_share(share_id));

-- ============================================================================================ actions
-- Find someone by their exact handle. Returns nothing for yourself, unknown handles and blocked people alike.
create or replace function public.find_profile_by_handle(h text)
returns table (id uuid, handle text, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.handle, p.display_name
  from public.profiles p
  where auth.uid() is not null
    and p.handle = lower(btrim(h))
    and p.id <> auth.uid()
    and not public.is_blocked_between(p.id, auth.uid());
$$;

-- Send a request. If they already asked you, this accepts it. The error is the same whether the handle is unknown, yours or blocked.
create or replace function public.send_friend_request(target_handle text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them uuid;
  existing public.friendships;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Create your profile first'; end if;
  select p.id into them from public.profiles p where p.handle = lower(btrim(target_handle));
  if them is null or them = me or public.is_blocked_between(me, them) then
    raise exception 'Could not send the request';
  end if;
  select * into existing from public.friendships f
    where least(f.requester, f.addressee) = least(me, them) and greatest(f.requester, f.addressee) = greatest(me, them);
  if found then
    if existing.status = 'accepted' then return 'already_friends'; end if;
    if existing.requester = me then return 'already_sent'; end if;
    update public.friendships set status = 'accepted', responded_at = now() where id = existing.id;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 50 then
    raise exception 'Too many pending requests';
  end if;
  insert into public.friendships (requester, addressee) values (me, them);
  return 'sent';
end $$;

create or replace function public.respond_friend_request(request_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if accept then
    update public.friendships set status = 'accepted', responded_at = now()
      where id = request_id and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships where id = request_id and addressee = auth.uid() and status = 'pending';
  end if;
  if not found then raise exception 'Request not found'; end if;
end $$;

create or replace function public.block_user(target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if target = me or not exists (select 1 from public.profiles where id = target) then raise exception 'Could not block'; end if;
  insert into public.blocks (blocker, blocked) values (me, target) on conflict do nothing;
  delete from public.friendships
    where least(requester, addressee) = least(me, target) and greatest(requester, addressee) = greatest(me, target);
  delete from public.share_recipients sr using public.shares s
    where sr.share_id = s.id and ((s.owner = me and sr.friend = target) or (s.owner = target and sr.friend = me));
end $$;

create or replace function public.unblock_user(target uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.blocks where blocker = auth.uid() and blocked = target;
$$;

create or replace function public.revoke_share(share_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.shares set revoked_at = now() where id = share_id and owner = auth.uid() and revoked_at is null;
  if not found then raise exception 'Share not found'; end if;
end $$;

-- ============================================================================================ privileges
-- Nothing for anonymous visitors. Signed-in users get table access (limited by RLS above) and the action functions.
-- Supabase hands new tables broad default privileges; take them all away first, then grant back only what is needed.
revoke all on public.profiles, public.friendships, public.blocks, public.shares, public.share_recipients from anon, authenticated, public;
grant select, insert, update on public.profiles to authenticated;
grant select, delete on public.friendships to authenticated;
grant select on public.blocks to authenticated;
grant select, insert, delete on public.shares to authenticated;
grant select, insert, delete on public.share_recipients to authenticated;

revoke all on function public.find_profile_by_handle(text), public.send_friend_request(text), public.respond_friend_request(uuid, boolean),
  public.block_user(uuid), public.unblock_user(uuid), public.revoke_share(uuid),
  public.are_friends(uuid, uuid), public.is_blocked_between(uuid, uuid), public.owns_share(uuid), public.is_share_recipient(uuid, uuid) from public, anon;
grant execute on function public.find_profile_by_handle(text), public.send_friend_request(text), public.respond_friend_request(uuid, boolean),
  public.block_user(uuid), public.unblock_user(uuid), public.revoke_share(uuid),
  public.are_friends(uuid, uuid), public.is_blocked_between(uuid, uuid), public.owns_share(uuid), public.is_share_recipient(uuid, uuid) to authenticated;
