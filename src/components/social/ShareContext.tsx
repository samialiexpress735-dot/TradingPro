import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Check, EyeOff, Eye, X } from 'lucide-react';
import { FriendEntry, SocialApi, SocialMode, useSocial } from '../../lib/social';
import { ShareKind, ShareOptions, ShareSnapshot, snapshotTitle } from '../../utils/shareSnapshots';

/** What a screen hands over when someone presses "Share": how to build the snapshot, once the options are known. */
export interface ShareRequest {
  kind: ShareKind;
  label: string;
  build: (opts: ShareOptions) => ShareSnapshot;
}

const Ctx = createContext<{ openShare: (r: ShareRequest) => void }>({ openShare: () => undefined });
export const useShare = () => useContext(Ctx);

const HIDDEN: Record<ShareKind, string[]> = {
  trade: ['position size', 'entry and exit prices', 'dollar P&L and fees'],
  strategy: ['dollar P&L', 'average win and loss in dollars'],
  month: ['dollar P&L', 'target amount'],
};
const SHOWN: Record<ShareKind, string[]> = {
  trade: ['symbol and direction', 'dates', 'return %', 'R-multiple', 'strategy name'],
  strategy: ['name, description and rules', 'trade count, win rate, profit factor', 'return curve in %'],
  month: ['return %', 'trade count, win rate, profit factor', 'target progress %'],
};
const NEVER = 'notes, screenshots, emotions, mistakes and your account size';

interface ProviderProps {
  children: React.ReactNode;
  startingBalance: number;
  userKey?: string;
  onGoToFriends: () => void;
}

export const ShareProvider: React.FC<ProviderProps> = ({ children, startingBalance, userKey, onGoToFriends }) => {
  const [request, setRequest] = useState<ShareRequest | null>(null);
  const openShare = useCallback((r: ShareRequest) => setRequest(r), []);
  const { mode, api } = useSocial(userKey);

  return (
    <Ctx.Provider value={{ openShare }}>
      {children}
      {request && (
        <ShareDialog request={request} mode={mode} api={api} startingBalance={startingBalance} onClose={() => setRequest(null)} onGoToFriends={() => { setRequest(null); onGoToFriends(); }} />
      )}
    </Ctx.Provider>
  );
};

const ShareDialog: React.FC<{
  request: ShareRequest;
  mode: SocialMode;
  api: SocialApi | null;
  startingBalance: number;
  onClose: () => void;
  onGoToFriends: () => void;
}> = ({ request, mode, api, startingBalance, onClose, onGoToFriends }) => {
  const [friends, setFriends] = useState<FriendEntry[] | null>(null);
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  const [hide, setHide] = useState(true);
  const [audience, setAudience] = useState<'friends' | 'selected'>('friends');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    (async () => {
      try {
        const [p, o] = await Promise.all([api.getMyProfile(), api.overview()]);
        if (!alive) return;
        setHasProfile(!!p);
        setFriends(o.friends);
      } catch (e: any) {
        if (alive) setError(e.message || 'Could not load your friends.');
      }
    })();
    return () => {
      alive = false;
    };
  }, [api]);

  const submit = async () => {
    if (!api) return;
    setBusy(true);
    setError(null);
    try {
      const snapshot = request.build({ hideAmounts: hide, startingBalance });
      await api.createShare({ kind: request.kind, title: snapshotTitle(snapshot), snapshot, hideAmounts: hide, audience, recipientIds: [...picked] });
      setDone(true);
    } catch (e: any) {
      setError(e.message || 'Could not share.');
    } finally {
      setBusy(false);
    }
  };

  const blocked =
    mode === 'loading' ? 'Checking…' :
    mode === 'not_configured' ? 'Sharing needs your own Supabase project. Open Friends to see how to set it up, or to preview the screens.' :
    mode === 'signed_out' ? 'Sign in to share with friends.' :
    hasProfile === false ? 'Choose a handle first so friends can find you.' :
    friends && friends.length === 0 ? 'You have no friends yet. Add someone first.' : null;
  const canShare = !blocked && friends !== null && (audience === 'friends' || picked.size > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Share with friends" onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-lg">
        <div className="flex items-center justify-between px-5 pt-4">
          <div>
            <h2 className="text-base font-bold text-ink">Share with friends</h2>
            <p className="text-xs text-muted">{request.label}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-sunken cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        {done ? (
          <div className="px-5 py-8 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-full bg-profit-bg text-profit flex items-center justify-center"><Check className="w-5 h-5" /></div>
            <p className="font-semibold text-ink text-sm">Shared</p>
            <p className="text-xs text-muted">A snapshot was sent. You can stop sharing it any time from Friends → My shares.</p>
            <div className="flex gap-2 justify-center pt-1">
              <button type="button" onClick={onGoToFriends} className="px-3.5 py-2 text-xs font-bold bg-brand-solid hover:bg-brand-solid-hover text-white rounded-xl cursor-pointer">Open My shares</button>
              <button type="button" onClick={onClose} className="px-3.5 py-2 text-xs font-semibold border border-line rounded-xl hover:bg-sunken cursor-pointer">Close</button>
            </div>
          </div>
        ) : blocked ? (
          <div className="px-5 py-6 space-y-3">
            <p className="text-sm text-ink-soft">{blocked}</p>
            {mode !== 'loading' && (
              <button type="button" onClick={onGoToFriends} className="px-3.5 py-2 text-xs font-bold bg-brand-solid hover:bg-brand-solid-hover text-white rounded-xl cursor-pointer">Open Friends</button>
            )}
          </div>
        ) : (
          <div className="px-5 py-4 space-y-4">
            {mode === 'preview' && <p className="text-[11px] px-3 py-2 rounded-lg bg-warn-bg text-brand border border-warn-line">Preview mode: nothing is sent to anyone.</p>}

            <label className="flex items-start gap-3 p-3 bg-surface-alt border border-line-soft rounded-xl cursor-pointer">
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="mt-0.5 accent-[var(--brand-solid)]" />
              <span className="text-xs">
                <span className="font-semibold text-ink flex items-center gap-1.5">{hide ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />} Hide dollar amounts</span>
                <span className="text-muted block mt-0.5">Friends see percentages and R, not money. Recommended.</span>
              </span>
            </label>

            <div className="text-[11px] text-muted space-y-1">
              <p><strong className="text-ink-soft">Friends will see:</strong> {SHOWN[request.kind].join(', ')}.</p>
              {hide && <p><strong className="text-ink-soft">Hidden:</strong> {HIDDEN[request.kind].join(', ')}.</p>}
              <p><strong className="text-ink-soft">Never shared:</strong> {NEVER}.</p>
              <p>It is a snapshot: later edits do not change it.</p>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-ink-soft mb-1">Who can see it</legend>
              <label className="flex items-center gap-2 text-xs text-ink cursor-pointer"><input type="radio" name="aud" checked={audience === 'friends'} onChange={() => setAudience('friends')} className="accent-[var(--brand-solid)]" /> All my friends ({friends?.length ?? 0})</label>
              <label className="flex items-center gap-2 text-xs text-ink cursor-pointer"><input type="radio" name="aud" checked={audience === 'selected'} onChange={() => setAudience('selected')} className="accent-[var(--brand-solid)]" /> Only friends I pick</label>
              {audience === 'selected' && (
                <ul className="ml-6 space-y-1 max-h-36 overflow-y-auto">
                  {(friends ?? []).map((f) => (
                    <li key={f.id}>
                      <label className="flex items-center gap-2 text-xs text-ink-soft cursor-pointer">
                        <input type="checkbox" checked={picked.has(f.id)} onChange={() => setPicked((p) => { const n = new Set(p); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })} className="accent-[var(--brand-solid)]" />
                        {f.displayName} <span className="text-faint">@{f.handle}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            {error && <p role="alert" className="text-xs font-semibold text-loss">{error}</p>}

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="px-4 py-2.5 text-xs font-semibold text-muted border border-line rounded-xl hover:bg-sunken cursor-pointer">Cancel</button>
              <button type="button" disabled={!canShare || busy} onClick={submit} className="flex-1 px-4 py-2.5 bg-brand-solid hover:bg-brand-solid-hover disabled:opacity-50 text-white text-sm font-bold rounded-xl cursor-pointer disabled:cursor-not-allowed">
                {busy ? 'Sharing…' : 'Share'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
