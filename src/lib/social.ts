import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import type { ShareKind, ShareSnapshot } from '../utils/shareSnapshots';

export interface Profile {
  id: string;
  handle: string;
  displayName: string;
}
export interface FriendEntry extends Profile {
  friendshipId: string;
}
export interface RequestEntry {
  id: string;
  profile: Profile;
}
export interface ShareEntry {
  id: string;
  owner: Profile | null;
  ownerId: string;
  kind: ShareKind;
  title: string;
  snapshot: ShareSnapshot;
  hideAmounts: boolean;
  audience: 'friends' | 'selected';
  createdAt: string;
  revokedAt: string | null;
}
export interface FriendsOverview {
  friends: FriendEntry[];
  incoming: RequestEntry[];
  outgoing: RequestEntry[];
  blocked: Profile[];
}
export interface NewShare {
  kind: ShareKind;
  title: string;
  snapshot: ShareSnapshot;
  hideAmounts: boolean;
  audience: 'friends' | 'selected';
  recipientIds: string[];
}
export type RequestResult = 'sent' | 'accepted' | 'already_friends' | 'already_sent';

export interface SocialApi {
  getMyProfile(): Promise<Profile | null>;
  createProfile(handle: string, displayName: string): Promise<Profile>;
  findByHandle(handle: string): Promise<Profile | null>;
  sendRequest(handle: string): Promise<RequestResult>;
  overview(): Promise<FriendsOverview>;
  respond(requestId: string, accept: boolean): Promise<void>;
  removeFriendship(friendshipId: string): Promise<void>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  createShare(share: NewShare): Promise<string>;
  listShares(): Promise<{ mine: ShareEntry[]; withMe: ShareEntry[] }>;
  revokeShare(id: string): Promise<void>;
}

export const HANDLE_HELP = 'Handles are 3 to 20 characters: lowercase letters, numbers and underscores.';
export const normalizeHandle = (h: string) => h.trim().replace(/^@/, '').toLowerCase();
export const isValidHandle = (h: string) => /^[a-z0-9_]{3,20}$/.test(h);

// ---------------------------------------------------------------------------------------------- real backend (Supabase)

const toProfile = (r: any): Profile => ({ id: r.id, handle: r.handle, displayName: r.display_name });

function friendlyError(e: any, fallback: string): Error {
  const msg = String(e?.message || '');
  if (e?.code === '23505') return new Error('That handle is already taken.');
  if (e?.code === '23514') return new Error(HANDLE_HELP);
  if (/Could not send the request/i.test(msg)) return new Error('No request was sent. Check the handle, and make sure you have not blocked or been blocked.');
  if (/Too many pending/i.test(msg)) return new Error('You have too many pending requests. Wait for some to be answered.');
  return new Error(fallback);
}

export function createSupabaseSocialApi(sb: SupabaseClient): SocialApi {
  const myId = async (): Promise<string> => {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('Please sign in first.');
    return data.session.user.id;
  };
  const profilesById = async (ids: string[]): Promise<Map<string, Profile>> => {
    const map = new Map<string, Profile>();
    if (!ids.length) return map;
    const { data, error } = await sb.from('profiles').select('id, handle, display_name').in('id', [...new Set(ids)]);
    if (error) throw friendlyError(error, 'Could not load profiles.');
    (data || []).forEach((r: any) => map.set(r.id, toProfile(r)));
    return map;
  };
  const shareFromRow = (r: any, owners: Map<string, Profile>): ShareEntry => ({
    id: r.id,
    ownerId: r.owner,
    owner: owners.get(r.owner) ?? null,
    kind: r.kind,
    title: r.title,
    snapshot: r.payload as ShareSnapshot,
    hideAmounts: r.hide_amounts,
    audience: r.audience,
    createdAt: r.created_at,
    revokedAt: r.revoked_at,
  });

  return {
    async getMyProfile() {
      const id = await myId();
      const { data, error } = await sb.from('profiles').select('id, handle, display_name').eq('id', id).maybeSingle();
      if (error) throw friendlyError(error, 'Could not load your profile.');
      return data ? toProfile(data) : null;
    },
    async createProfile(handle, displayName) {
      const id = await myId();
      const h = normalizeHandle(handle);
      if (!isValidHandle(h)) throw new Error(HANDLE_HELP);
      const { data, error } = await sb.from('profiles').insert({ id, handle: h, display_name: displayName.trim().slice(0, 40) }).select('id, handle, display_name').single();
      if (error) throw friendlyError(error, 'Could not create your profile.');
      return toProfile(data);
    },
    async findByHandle(handle) {
      const { data, error } = await sb.rpc('find_profile_by_handle', { h: normalizeHandle(handle) });
      if (error) throw friendlyError(error, 'Search failed.');
      return data && data.length ? toProfile(data[0]) : null;
    },
    async sendRequest(handle) {
      const { data, error } = await sb.rpc('send_friend_request', { target_handle: normalizeHandle(handle) });
      if (error) throw friendlyError(error, 'Could not send the request.');
      return data as RequestResult;
    },
    async overview() {
      const me = await myId();
      const [{ data: fs, error: e1 }, { data: bs, error: e2 }] = await Promise.all([
        sb.from('friendships').select('id, requester, addressee, status'),
        sb.from('blocks').select('blocked'),
      ]);
      if (e1 || e2) throw friendlyError(e1 || e2, 'Could not load your friends.');
      const rows = fs || [];
      const profiles = await profilesById([...rows.map((r: any) => (r.requester === me ? r.addressee : r.requester)), ...(bs || []).map((b: any) => b.blocked)]);
      const other = (r: any) => profiles.get(r.requester === me ? r.addressee : r.requester);
      const out: FriendsOverview = { friends: [], incoming: [], outgoing: [], blocked: [] };
      for (const r of rows) {
        const p = other(r);
        if (!p) continue;
        if (r.status === 'accepted') out.friends.push({ ...p, friendshipId: r.id });
        else if (r.addressee === me) out.incoming.push({ id: r.id, profile: p });
        else out.outgoing.push({ id: r.id, profile: p });
      }
      out.blocked = (bs || []).map((b: any) => profiles.get(b.blocked)).filter(Boolean) as Profile[];
      out.friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
      return out;
    },
    async respond(requestId, accept) {
      const { error } = await sb.rpc('respond_friend_request', { request_id: requestId, accept });
      if (error) throw friendlyError(error, 'Could not answer the request.');
    },
    async removeFriendship(friendshipId) {
      const { error } = await sb.from('friendships').delete().eq('id', friendshipId);
      if (error) throw friendlyError(error, 'Could not remove this friend.');
    },
    async block(userId) {
      const { error } = await sb.rpc('block_user', { target: userId });
      if (error) throw friendlyError(error, 'Could not block this person.');
    },
    async unblock(userId) {
      const { error } = await sb.rpc('unblock_user', { target: userId });
      if (error) throw friendlyError(error, 'Could not unblock this person.');
    },
    async createShare(share) {
      const owner = await myId();
      if (share.audience === 'selected' && share.recipientIds.length === 0) throw new Error('Pick at least one friend.');
      const { data, error } = await sb
        .from('shares')
        .insert({ owner, kind: share.kind, title: share.title.slice(0, 120), payload: share.snapshot, hide_amounts: share.hideAmounts, audience: share.audience })
        .select('id')
        .single();
      if (error) throw friendlyError(error, 'Could not share. The snapshot may be too large.');
      if (share.audience === 'selected') {
        const { error: e2 } = await sb.from('share_recipients').insert(share.recipientIds.map((friend) => ({ share_id: data.id, friend })));
        if (e2) {
          await sb.rpc('revoke_share', { share_id: data.id }); // never leave a half-created "selected" share
          throw friendlyError(e2, 'Could not add those friends.');
        }
      }
      return data.id as string;
    },
    async listShares() {
      const me = await myId();
      const { data, error } = await sb.from('shares').select('*').order('created_at', { ascending: false }).limit(200);
      if (error) throw friendlyError(error, 'Could not load shares.');
      const rows = data || [];
      const owners = await profilesById(rows.map((r: any) => r.owner));
      const all = rows.map((r: any) => shareFromRow(r, owners));
      return { mine: all.filter((s) => s.ownerId === me), withMe: all.filter((s) => s.ownerId !== me) };
    },
    async revokeShare(id) {
      const { error } = await sb.rpc('revoke_share', { share_id: id });
      if (error) throw friendlyError(error, 'Could not revoke this share.');
    },
  };
}

// ---------------------------------------------------------------------------------------------- preview (no backend)

const PREVIEW_KEY = 'tradepulse:socialPreview';
export const isPreviewOn = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
};
export const setPreview = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PREVIEW_KEY, '1');
    else localStorage.removeItem(PREVIEW_KEY);
  } catch {
    /* ignore */
  }
};

/** Sample friends and shares held in memory, so the screens can be seen without a backend. Nothing is stored or sent anywhere. */
export function createPreviewSocialApi(): SocialApi {
  const prof = (id: string, handle: string, displayName: string): Profile => ({ id, handle, displayName });
  const me = prof('me', 'you_preview', 'You (preview)');
  const maya = prof('u1', 'maya_fx', 'Maya');
  const leo = prof('u2', 'leo_trades', 'Leo');
  const sofia = prof('u3', 'sofia_k', 'Sofia');
  const omar = prof('u4', 'omar_q', 'Omar');
  const state = {
    friends: [{ ...maya, friendshipId: 'f1' }, { ...leo, friendshipId: 'f2' }, { ...sofia, friendshipId: 'f3' }] as FriendEntry[],
    incoming: [{ id: 'r1', profile: omar }] as RequestEntry[],
    outgoing: [] as RequestEntry[],
    blocked: [] as Profile[],
    mine: [] as ShareEntry[],
    withMe: [
      {
        id: 's1', ownerId: 'u1', owner: maya, kind: 'trade', title: 'EURUSD long', hideAmounts: true, audience: 'friends', createdAt: '2026-12-22T10:00:00Z', revokedAt: null,
        snapshot: { v: 1, kind: 'trade', symbol: 'EURUSD', direction: 'long', assetClass: 'forex', openedOn: '2026-12-21', closedOn: '2026-12-22', strategy: 'London Breakout', outcome: 'win', returnPct: 0.84, rMultiple: 2.1 },
      },
      {
        id: 's2', ownerId: 'u2', owner: leo, kind: 'strategy', title: 'Opening Range Breakout', hideAmounts: true, audience: 'friends', createdAt: '2026-12-20T09:00:00Z', revokedAt: null,
        snapshot: {
          v: 1, kind: 'strategy', name: 'Opening Range Breakout', color: '#6458a0',
          description: 'Trade the first 15-minute range break with volume confirmation.',
          rules: ['Wait for the 15-minute candle to close', 'Volume above 1.5x average', 'Stop on the other side of the range', 'Minimum 2R target'],
          stats: { trades: 42, wins: 24, losses: 18, winRate: 57.14, profitFactor: 1.9, avgR: 0.46 },
          curvePct: [0.4, 0.9, 0.6, 1.3, 1.1, 1.8, 2.4, 2.1, 2.9, 3.6, 3.2, 4.1, 4.8, 4.4, 5.3],
        },
      },
      {
        id: 's3', ownerId: 'u3', owner: sofia, kind: 'month', title: 'November 2026', hideAmounts: false, audience: 'friends', createdAt: '2026-12-01T08:00:00Z', revokedAt: null,
        snapshot: { v: 1, kind: 'month', month: '2026-11', label: 'November 2026', trades: 31, winRate: 61.29, profitFactor: 2.2, returnPct: 4.3, target: { progressPct: 107.5, status: 'achieved' }, amounts: { netPnl: 2150, targetAmount: 2000 } },
      },
    ] as ShareEntry[],
  };
  const find = (h: string) => [maya, leo, sofia, omar].find((p) => p.handle === normalizeHandle(h)) ?? null;
  const delay = <T,>(v: T) => Promise.resolve(v);
  return {
    getMyProfile: () => delay(me),
    createProfile: (h, n) => delay(prof('me', normalizeHandle(h), n)),
    findByHandle: (h) => delay(find(h)),
    async sendRequest(h) {
      const p = find(h);
      if (!p) throw new Error('No request was sent. Check the handle, and make sure you have not blocked or been blocked.');
      if (state.friends.some((f) => f.id === p.id)) return 'already_friends';
      if (state.outgoing.some((o) => o.profile.id === p.id)) return 'already_sent';
      state.outgoing.push({ id: `o-${p.id}`, profile: p });
      return 'sent';
    },
    overview: () => delay({ friends: [...state.friends], incoming: [...state.incoming], outgoing: [...state.outgoing], blocked: [...state.blocked] }),
    async respond(id, accept) {
      const r = state.incoming.find((x) => x.id === id);
      state.incoming = state.incoming.filter((x) => x.id !== id);
      if (r && accept) state.friends.push({ ...r.profile, friendshipId: `f-${r.profile.id}` });
    },
    async removeFriendship(id) {
      state.friends = state.friends.filter((f) => f.friendshipId !== id);
      state.outgoing = state.outgoing.filter((o) => o.id !== id);
    },
    async block(userId) {
      const f = state.friends.find((x) => x.id === userId);
      if (f) state.blocked.push({ id: f.id, handle: f.handle, displayName: f.displayName });
      state.friends = state.friends.filter((x) => x.id !== userId);
      state.withMe = state.withMe.filter((s) => s.ownerId !== userId);
    },
    async unblock(userId) {
      state.blocked = state.blocked.filter((b) => b.id !== userId);
    },
    async createShare(s) {
      const id = `mine-${state.mine.length + 1}`;
      state.mine.unshift({ id, ownerId: 'me', owner: me, kind: s.kind, title: s.title, snapshot: s.snapshot, hideAmounts: s.hideAmounts, audience: s.audience, createdAt: new Date().toISOString(), revokedAt: null });
      return id;
    },
    listShares: () => delay({ mine: [...state.mine], withMe: [...state.withMe] }),
    async revokeShare(id) {
      const s = state.mine.find((x) => x.id === id);
      if (s) s.revokedAt = new Date().toISOString();
    },
  };
}

// ---------------------------------------------------------------------------------------------- which mode are we in

export type SocialMode = 'loading' | 'preview' | 'not_configured' | 'signed_out' | 'ready';

let previewSingleton: SocialApi | null = null;

/** Works out whether friends can be used right now, and gives the matching API. */
export function useSocial(userKey?: string): { mode: SocialMode; api: SocialApi | null; refreshMode: () => void } {
  const [mode, setMode] = useState<SocialMode>('loading');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (isPreviewOn()) return alive && setMode('preview');
      if (!supabase) return alive && setMode('not_configured');
      const { data } = await supabase.auth.getSession();
      if (alive) setMode(data.session ? 'ready' : 'signed_out');
    })();
    return () => {
      alive = false;
    };
  }, [userKey, tick]);

  const api = useMemo<SocialApi | null>(() => {
    if (mode === 'preview') return (previewSingleton ??= createPreviewSocialApi());
    if (mode === 'ready' && supabase) return createSupabaseSocialApi(supabase);
    return null;
  }, [mode]);

  return { mode, api, refreshMode: () => setTick((n) => n + 1) };
}
