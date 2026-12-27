import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Link2, Share2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { FriendsOverview, HANDLE_HELP, Profile, ShareEntry, SocialApi, isPreviewOn, isValidHandle, normalizeHandle, setPreview, useSocial } from '../../lib/social';
import { SharedCard } from './SharedCard';
import type { StrategySnapshot } from '../../utils/shareSnapshots';

type Tab = 'friends' | 'withMe' | 'mine';

interface Props {
  userKey?: string;
  onOpenAuth?: () => void;
  onCopyStrategy: (s: StrategySnapshot) => void;
}

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <section className={`bg-surface border border-line rounded-2xl p-5 shadow-xs ${className}`}>{children}</section>
);
const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'quiet' | 'danger' }> = ({ kind = 'quiet', className = '', ...p }) => (
  <button
    type="button"
    {...p}
    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
      kind === 'primary' ? 'bg-brand-solid hover:bg-brand-solid-hover text-white' : kind === 'danger' ? 'text-loss border border-loss-line hover:bg-loss-bg' : 'text-ink-soft border border-line hover:bg-sunken'
    } ${className}`}
  />
);

export const FriendsView: React.FC<Props> = ({ userKey, onOpenAuth, onCopyStrategy }) => {
  const { mode, api, refreshMode } = useSocial(userKey);

  if (mode === 'loading') return <p className="text-sm text-muted py-10 text-center">Loading…</p>;

  if (mode === 'not_configured') {
    return (
      <div className="space-y-4 max-w-2xl">
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Users className="w-4 h-4 text-brand" /> Friends need your own cloud project</h2>
          <p className="text-sm text-muted">
            Friends, requests and shared trades are stored in a database that you own, so they only work after you connect your own Supabase project. Until then the journal runs
            fully on this device and nothing is shared.
          </p>
          <ol className="text-xs text-muted list-decimal ml-5 space-y-1">
            <li>Create a free Supabase project.</li>
            <li>Run <code className="font-mono text-ink-soft">supabase-schema.sql</code>, then <code className="font-mono text-ink-soft">supabase/social.sql</code>, in its SQL editor.</li>
            <li>Put its URL and anon key in <code className="font-mono text-ink-soft">.env</code> (see <code className="font-mono text-ink-soft">.env.example</code>) and restart.</li>
            <li>Sign up in the app, then come back here.</li>
          </ol>
          <div className="pt-1">
            <Btn kind="primary" onClick={() => { setPreview(true); refreshMode(); }}>Preview with sample friends</Btn>
            <span className="text-[11px] text-faint ml-2">Nothing is stored or sent.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (mode === 'signed_out') {
    return (
      <Card className="max-w-xl space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Users className="w-4 h-4 text-brand" /> Sign in to use friends</h2>
        <p className="text-sm text-muted">Friends and shared trades belong to your account. Sign in or create an account to continue.</p>
        {onOpenAuth && <Btn kind="primary" onClick={onOpenAuth}>Sign in</Btn>}
      </Card>
    );
  }

  return <Social api={api!} preview={mode === 'preview'} onCopyStrategy={onCopyStrategy} onLeavePreview={() => { setPreview(false); refreshMode(); }} />;
};

const Social: React.FC<{ api: SocialApi; preview: boolean; onCopyStrategy: (s: StrategySnapshot) => void; onLeavePreview: () => void }> = ({ api, preview, onCopyStrategy, onLeavePreview }) => {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('friends');
  const [overview, setOverview] = useState<FriendsOverview | null>(null);
  const [shares, setShares] = useState<{ mine: ShareEntry[]; withMe: ShareEntry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [handleInput, setHandleInput] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('friend') ?? ''; } catch { return ''; }
  });
  const [confirm, setConfirm] = useState<{ kind: 'remove' | 'block'; id: string; userId: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const profile = await api.getMyProfile();
      setMe(profile);
      if (profile) {
        const [o, s] = await Promise.all([api.overview(), api.listShares()]);
        setOverview(o);
        setShares(s);
      }
    } catch (e: any) {
      setError(e.message || 'Something went wrong.');
      setMe((m) => (m === undefined ? null : m));
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, okMsg?: string) => {
    try {
      setError(null);
      await fn();
      if (okMsg) setNotice(okMsg);
      await load();
    } catch (e: any) {
      setError(e.message || 'Something went wrong.');
    }
  };

  if (me === undefined) return <p className="text-sm text-muted py-10 text-center">Loading…</p>;

  // ---- choose a handle
  if (me === null) {
    return <ProfileForm onCreate={(h, n) => act(() => api.createProfile(h, n))} error={error} preview={preview} />;
  }

  const inviteLink = `${window.location.origin}/?friend=${me.handle}`;
  const pendingIn = overview?.incoming.length ?? 0;
  const tabBtn = (id: Tab, label: string, badge?: number) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(null); setNotice(null); }} className={`pb-2 text-sm font-semibold whitespace-nowrap border-b-2 cursor-pointer ${tab === id ? 'border-brand-solid text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
      {label}{badge ? <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-brand-solid text-white text-[10px] font-bold">{badge}</span> : null}
    </button>
  );

  return (
    <div className="space-y-5">
      {preview && (
        <div className="px-4 py-2.5 rounded-xl bg-warn-bg border border-warn-line text-xs text-brand flex items-center justify-between gap-3">
          <span>Preview mode: these friends and shares are samples. Nothing is stored or sent.</span>
          <Btn onClick={onLeavePreview}>Leave preview</Btn>
        </div>
      )}

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold text-ink">{me.displayName} <span className="text-muted font-normal">@{me.handle}</span></p>
          <p className="text-xs text-muted mt-0.5">Friends find you by this handle.</p>
        </div>
        <Btn onClick={() => { navigator.clipboard?.writeText(inviteLink); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
          {copied ? <><Check className="w-3 h-3 inline mr-1" />Copied</> : <><Link2 className="w-3 h-3 inline mr-1" />Copy invite link</>}
        </Btn>
      </Card>

      {error && <p role="alert" className="text-sm font-semibold text-loss px-1">{error}</p>}
      {notice && <p role="status" className="text-sm font-semibold text-profit px-1">{notice}</p>}

      <div role="tablist" className="flex gap-5 border-b border-line-soft">
        {tabBtn('friends', 'Friends', pendingIn)}
        {tabBtn('withMe', 'Shared with me', shares?.withMe.filter((s) => !s.revokedAt).length)}
        {tabBtn('mine', 'My shares')}
      </div>

      {tab === 'friends' && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-5">
            <Card className="space-y-3">
              <h2 className="text-sm font-bold text-ink flex items-center gap-2"><UserPlus className="w-4 h-4 text-brand" /> Add a friend</h2>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const h = normalizeHandle(handleInput);
                  if (!isValidHandle(h)) return setError(HANDLE_HELP);
                  act(async () => {
                    const r = await api.sendRequest(h);
                    setNotice(r === 'sent' ? `Request sent to @${h}.` : r === 'accepted' ? `You and @${h} are now friends.` : r === 'already_friends' ? `You are already friends with @${h}.` : `You already asked @${h}.`);
                    setHandleInput('');
                  });
                }}
              >
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted">@</span>
                  <input aria-label="Friend's handle" value={handleInput} onChange={(e) => { setHandleInput(e.target.value); setNotice(null); }} placeholder="their_handle" className="w-full h-9 pl-7 pr-3 bg-surface-alt border border-line-strong rounded-lg text-sm" />
                </div>
                <Btn kind="primary" type="submit">Send request</Btn>
              </form>
              <p className="text-[11px] text-faint">They must accept before anyone sees anything. You can unfriend or block at any time.</p>
            </Card>

            {pendingIn > 0 && (
              <Card className="space-y-2">
                <h2 className="text-sm font-bold text-ink">Requests for you</h2>
                {overview.incoming.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{r.profile.displayName} <span className="text-faint">@{r.profile.handle}</span></span>
                    <span className="flex gap-1.5">
                      <Btn kind="primary" onClick={() => act(() => api.respond(r.id, true), `You and @${r.profile.handle} are now friends.`)}>Accept</Btn>
                      <Btn onClick={() => act(() => api.respond(r.id, false))}>Decline</Btn>
                    </span>
                  </div>
                ))}
              </Card>
            )}
            {overview.outgoing.length > 0 && (
              <Card className="space-y-2">
                <h2 className="text-sm font-bold text-ink">Waiting for an answer</h2>
                {overview.outgoing.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{r.profile.displayName} <span className="text-faint">@{r.profile.handle}</span></span>
                    <Btn onClick={() => act(() => api.removeFriendship(r.id))}>Cancel</Btn>
                  </div>
                ))}
              </Card>
            )}
          </div>

          <div className="space-y-5">
            <Card className="space-y-2">
              <h2 className="text-sm font-bold text-ink">Your friends ({overview.friends.length})</h2>
              {overview.friends.length === 0 && <p className="text-xs text-muted">No friends yet. Send a request, or share your invite link.</p>}
              {overview.friends.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{f.displayName} <span className="text-faint">@{f.handle}</span></span>
                  <span className="flex gap-1.5">
                    <Btn aria-label={`Remove ${f.displayName}`} onClick={() => setConfirm({ kind: 'remove', id: f.friendshipId, userId: f.id, name: f.displayName })}><UserMinus className="w-3 h-3" /></Btn>
                    <Btn aria-label={`Block ${f.displayName}`} onClick={() => setConfirm({ kind: 'block', id: f.friendshipId, userId: f.id, name: f.displayName })}><Ban className="w-3 h-3" /></Btn>
                  </span>
                </div>
              ))}
              {confirm && (
                <div role="alertdialog" aria-label="Confirm" className="mt-2 p-3 rounded-xl bg-loss-bg-soft border border-loss-line text-xs space-y-2">
                  <p className="text-ink">
                    {confirm.kind === 'remove' ? `Remove ${confirm.name}? You will stop seeing each other's shares.` : `Block ${confirm.name}? They are removed as a friend and cannot find or contact you again.`}
                  </p>
                  <span className="flex gap-2">
                    <Btn kind="danger" onClick={() => { const c = confirm; setConfirm(null); act(() => (c.kind === 'remove' ? api.removeFriendship(c.id) : api.block(c.userId))); }}>{confirm.kind === 'remove' ? 'Remove' : 'Block'}</Btn>
                    <Btn onClick={() => setConfirm(null)}>Keep</Btn>
                  </span>
                </div>
              )}
            </Card>
            {overview.blocked.length > 0 && (
              <Card className="space-y-2">
                <h2 className="text-sm font-bold text-ink">Blocked</h2>
                {overview.blocked.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-sm">
                    <span>{b.displayName} <span className="text-faint">@{b.handle}</span></span>
                    <Btn onClick={() => act(() => api.unblock(b.id))}>Unblock</Btn>
                  </div>
                ))}
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'withMe' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {(shares?.withMe.filter((s) => !s.revokedAt) ?? []).length === 0 ? (
            <p className="text-sm text-muted col-span-full py-8 text-center">Nothing shared with you yet. When a friend shares a trade, strategy or month, it appears here.</p>
          ) : (
            shares!.withMe.filter((s) => !s.revokedAt).map((s) => <SharedCard key={s.id} share={s} mode="withMe" onCopyStrategy={onCopyStrategy} />)
          )}
        </div>
      )}

      {tab === 'mine' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {(shares?.mine ?? []).length === 0 ? (
            <p className="text-sm text-muted col-span-full py-8 text-center flex flex-col items-center gap-2"><Share2 className="w-5 h-5 text-faint" />You have not shared anything. Use the Share button on a trade, a strategy or a month.</p>
          ) : (
            shares!.mine.map((s) => <SharedCard key={s.id} share={s} mode="mine" onRevoke={(id) => act(() => api.revokeShare(id), 'Stopped sharing.')} />)
          )}
        </div>
      )}
    </div>
  );
};

const ProfileForm: React.FC<{ onCreate: (handle: string, name: string) => void; error: string | null; preview: boolean }> = ({ onCreate, error, preview }) => {
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const h = normalizeHandle(handle);
  return (
    <Card className="max-w-md space-y-3">
      <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Users className="w-4 h-4 text-brand" /> Choose your handle</h2>
      <p className="text-sm text-muted">Friends add you by handle. Your email is never shown to anyone.</p>
      {preview && <p className="text-[11px] text-brand">Preview mode: nothing is saved.</p>}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (isValidHandle(h) && name.trim()) onCreate(h, name.trim()); }}>
        <label className="block text-xs font-semibold text-ink-soft">Display name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1 w-full h-9 px-3 bg-surface-alt border border-line-strong rounded-lg text-sm font-normal" />
        </label>
        <label className="block text-xs font-semibold text-ink-soft">Handle
          <div className="relative mt-1"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted font-normal">@</span>
            <input value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={21} className="w-full h-9 pl-7 pr-3 bg-surface-alt border border-line-strong rounded-lg text-sm font-normal" />
          </div>
        </label>
        <p className={`text-[11px] ${handle && !isValidHandle(h) ? 'text-loss' : 'text-faint'}`}>{HANDLE_HELP}</p>
        {error && <p role="alert" className="text-xs font-semibold text-loss">{error}</p>}
        <Btn kind="primary" type="submit" disabled={!isValidHandle(h) || !name.trim()}>Create profile</Btn>
      </form>
    </Card>
  );
};
