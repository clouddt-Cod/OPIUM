import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, LogIn, LogOut, RefreshCw, Share2, UserPlus } from 'lucide-react';
import { libraryStore, useLibrarySnapshot } from '../../data/libraryStore';

export interface AccountOverlayProps {
  onClose: () => void;
  initialMode?: 'signin' | 'register';
}

export const AccountOverlay: React.FC<AccountOverlayProps> = ({
  onClose,
  initialMode = 'register',
}) => {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: false });
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [includeSampleClassics, setIncludeSampleClassics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeUser = snapshot.currentUser;
  const shareUrl =
    typeof window !== 'undefined' && activeUser
      ? `${window.location.origin}/?u=${encodeURIComponent(activeUser.username)}`
      : '';

  const handleCopyShare = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      setStatusMessage(`Share link: ${shareUrl}`);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setErrorMessage(null);
    try {
      await libraryStore.enqueueAllActiveForSync();
      const result = await libraryStore.syncNow();
      setStatusMessage(`Synced ${result.synced} records (seq ${result.latestSeq}).`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to sync right now.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await libraryStore.logoutAccount();
      setSwitchingAccount(false);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const normalized = username.trim().toLowerCase();
      if (mode === 'register') {
        await libraryStore.registerAccount({
          username: normalized,
          displayName: displayName.trim() || normalized,
          password,
          includeSampleClassics,
        });
      } else {
        await libraryStore.loginAccount({
          username: normalized,
          password,
        });
      }
      setSwitchingAccount(false);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to complete request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showSignedInCard = Boolean(activeUser && !switchingAccount);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#053327]/35 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={showSignedInCard ? 'Personal room account' : mode === 'register' ? 'Create room' : 'Sign in'}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="atelier-overlay relative w-full max-w-md rounded-2xl border border-[#064E3B]/15 bg-[#F8E7C9] p-6 shadow-2xl sm:p-7">
        <div className="flex items-center justify-between gap-4 border-b border-[#064E3B]/12 pb-4">
          <button
            type="button"
            onClick={() => {
              if (switchingAccount && activeUser) {
                setSwitchingAccount(false);
                setErrorMessage(null);
              } else {
                onClose();
              }
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-[#3B5F52] transition hover:text-[#053327]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {switchingAccount && activeUser ? 'Room details' : 'Back'}
          </button>

          {showSignedInCard ? (
            <span className="rounded-full border border-[#064E3B]/20 bg-[#F4DFBA] px-3 py-1 text-[11px] font-semibold text-[#064E3B]">
              @{activeUser!.username}
            </span>
          ) : (
            <div className="inline-flex rounded-full border border-[#064E3B]/18 bg-[#F4DFBA] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                }}
                className={`rounded-full px-3 py-1 transition ${
                  mode === 'register'
                    ? 'bg-[#064E3B] text-[#FDF7EC]'
                    : 'text-[#3B5F52] hover:text-[#053327]'
                }`}
              >
                Create room
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                className={`rounded-full px-3 py-1 transition ${
                  mode === 'signin'
                    ? 'bg-[#064E3B] text-[#FDF7EC]'
                    : 'text-[#3B5F52] hover:text-[#053327]'
                }`}
              >
                Sign in
              </button>
            </div>
          )}
        </div>

        {showSignedInCard && activeUser ? (
          <div className="mt-5 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-normal tracking-tight text-[#053327]">
                {activeUser.displayName}&apos;s room
              </h2>
              <p className="mt-1 text-sm text-[#3B5F52]">
                {snapshot.pendingOutboxCount > 0
                  ? `${snapshot.pendingOutboxCount} changes queued for sync`
                  : `Synced across your devices (seq ${snapshot.lastSyncSeq})`}
              </p>
            </div>

            <div className="rounded-xl border border-[#064E3B]/15 bg-[#FDF7EC]/75 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B5F52]">
                Shareable phone link
              </p>
              <p className="mt-1 truncate text-xs text-[#053327]">{shareUrl}</p>
              <button
                type="button"
                onClick={handleCopyShare}
                className="atelier-btn mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#064E3B] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FDF7EC]"
              >
                {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                {copiedShare ? 'Share link copied' : 'Copy read-only link'}
              </button>
            </div>

            {statusMessage && (
              <p className="text-xs text-[#064E3B]" role="status">
                {statusMessage}
              </p>
            )}
            {errorMessage && (
              <div className="rounded-xl border border-[#B8442A]/30 bg-[#B8442A]/10 px-3.5 py-2.5 text-xs text-[#8C2B16]">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#064E3B]/12 pt-4 text-xs">
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncNow}
                className="inline-flex min-h-[40px] items-center gap-1.5 font-semibold text-[#064E3B] underline underline-offset-4 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync now'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSwitchingAccount(true);
                  setMode('signin');
                  setUsername('');
                  setPassword('');
                  setErrorMessage(null);
                }}
                className="min-h-[40px] font-medium text-[#3B5F52] underline underline-offset-4 hover:text-[#053327]"
              >
                Switch account
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[#8C2B16] underline underline-offset-4"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <h2 className="font-display text-2xl font-normal tracking-tight text-[#053327]">
                {mode === 'register' ? 'Open your personal archive' : 'Sign in to your archive'}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#3B5F52]">
                {mode === 'register'
                  ? 'Claim a handle so your watched films, ratings, and notes sync across your phone and desktop.'
                  : 'Enter your handle and passphrase to load your synced shelf.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B5F52]">
                  Handle
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  pattern="[a-zA-Z0-9_\-]{2,24}"
                  placeholder="e.g. aanya"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#064E3B]/20 bg-[#FDF7EC]/90 px-3.5 py-2.5 text-sm text-[#053327] placeholder:text-[#3B5F52]/55 focus:border-[#064E3B] focus:outline-none"
                />
                <span className="mt-1 block text-[11px] text-[#3B5F52]">
                  2 to 24 characters using letters, numbers, hyphens, or underscores.
                </span>
              </label>

              {mode === 'register' && (
                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B5F52]">
                    Display name (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Shown on your room card"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#064E3B]/20 bg-[#FDF7EC]/90 px-3.5 py-2.5 text-sm text-[#053327] placeholder:text-[#3B5F52]/55 focus:border-[#064E3B] focus:outline-none"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3B5F52]">
                  Passphrase
                </span>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#064E3B]/20 bg-[#FDF7EC]/90 px-3.5 py-2.5 text-sm text-[#053327] placeholder:text-[#3B5F52]/55 focus:border-[#064E3B] focus:outline-none"
                />
              </label>

              {mode === 'register' && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#064E3B]/14 bg-[#F4DFBA]/60 px-3.5 py-2.5">
                  <input
                    type="checkbox"
                    checked={includeSampleClassics}
                    onChange={(event) => setIncludeSampleClassics(event.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                      includeSampleClassics
                        ? 'border-[#064E3B] bg-[#064E3B] text-[#FDF7EC]'
                        : 'border-[#064E3B]/35 bg-[#FDF7EC]'
                    }`}
                  >
                    {includeSampleClassics && <Check className="h-3 w-3" />}
                  </span>
                  <span className="text-xs leading-relaxed text-[#053327]">
                    Include 36 curated Telugu, English &amp; world classics across all genres (editable anytime).
                  </span>
                </label>
              )}

              {errorMessage && (
                <div className="rounded-xl border border-[#B8442A]/30 bg-[#B8442A]/10 px-3.5 py-2.5 text-xs text-[#8C2B16]">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="atelier-btn inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#064E3B] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FDF7EC] transition hover:bg-[#053327] disabled:opacity-60"
              >
                {mode === 'register' ? (
                  <UserPlus className="h-3.5 w-3.5" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                {submitting
                  ? mode === 'register'
                    ? 'Creating room...'
                    : 'Signing in...'
                  : mode === 'register'
                    ? 'Create personal room'
                    : 'Sign in'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
