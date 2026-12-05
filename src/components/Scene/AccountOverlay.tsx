import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, LogIn, LogOut, RefreshCw, Share2, UserPlus } from 'lucide-react';
import { libraryStore, useLibrarySnapshot } from '../../data/libraryStore';
import { resolvePosterImageSrc } from '../../lib/palette';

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
  const [showPassword, setShowPassword] = useState(false);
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
  const activeFilms = snapshot.films.filter((f) => !f.deletedAt);
  const previewPosters = activeFilms.slice(0, 3);
  const cleanPreviewHandle = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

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
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#053327]/40 px-4 py-4 backdrop-blur-sm sm:items-center sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-label={showSignedInCard ? 'Personal room account' : mode === 'register' ? 'Create room' : 'Sign in'}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Bound Hardcover Collector Folio */}
      <div className="overlay-fade-in salon-grain relative my-auto w-full max-w-[464px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[6px] border border-[#064E3B]/25 bg-[#F8E7C9] pl-3.5 shadow-[0_32px_70px_rgba(4,28,21,0.38)]">
        {/* Left linen cloth binding gutter */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-3.5"
          style={{
            background:
              'linear-gradient(90deg, rgba(6, 78, 59, 0.28) 0%, rgba(255, 250, 240, 0.35) 36%, rgba(6, 78, 59, 0.14) 72%, transparent 100%)',
          }}
        />
        {/* Inner archival gilt frame rule */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[2px] border border-[#064E3B]/14"
        />

        <div className="relative z-10 p-6 sm:p-7">
          {/* Top Archival Folio Stamp */}
          <div className="flex items-center justify-between gap-4 border-b border-[#064E3B]/14 pb-3.5">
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
              className="font-ui inline-flex min-h-[36px] items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-[#3B5F52] transition hover:text-[#053327]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#064E3B]" />
              {switchingAccount && activeUser ? 'Room card' : 'Back'}
            </button>

            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#85550E]">
              {showSignedInCard ? 'OPIUM · YOUR ROOM' : 'OPIUM · PERSONAL ROOM'}
            </span>
          </div>

          {showSignedInCard && activeUser ? (
            <div className="mt-5 space-y-5">
              {/* Mini Fanned Room Card + Satin Shimmer */}
              <div className="relative overflow-hidden rounded-[4px] border border-[#064E3B]/18 bg-[#F4DFBA]/75 p-4">
                <span
                  aria-hidden="true"
                  className="folio-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-transparent via-[#FFFDF7]/50 to-transparent"
                />
                <div className="relative flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A66F1E]">
                      @{activeUser.username} · {activeFilms.length} entries
                    </p>
                    <h2 className="font-display mt-1 truncate text-3xl font-normal tracking-tight text-[#053327]">
                      {activeUser.displayName}&apos;s room
                    </h2>
                    <p className="font-ui mt-1 text-xs text-[#3B5F52]">
                      {snapshot.pendingOutboxCount > 0
                        ? `${snapshot.pendingOutboxCount} changes queued for cloud sync`
                        : `Synced across devices · seq ${snapshot.lastSyncSeq}`}
                    </p>
                  </div>

                  {/* Mini fanned poster stack */}
                  <div className="flex shrink-0 items-center -space-x-4 pr-1" aria-hidden="true">
                    {previewPosters.length > 0 ? (
                      previewPosters.map((item, idx) => {
                        const src = resolvePosterImageSrc(item, 'w185');
                        return (
                          <div
                            key={item.id}
                            className="h-14 w-9 overflow-hidden rounded-[2px] border border-[#064E3B]/25 bg-[#064E3B] shadow-md"
                            style={{
                              transform: `rotate(${(idx - 1) * 5}deg) translateY(${idx === 1 ? -2 : 0}px)`,
                            }}
                          >
                            {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : null}
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#064E3B]/25 bg-[#064E3B]/10 font-mono text-[10px] font-semibold tracking-widest text-[#064E3B]">
                        OPM
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-[4px] border border-[#064E3B]/16 bg-[#FDF7EC]/70 p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#3B5F52]">
                  Shareable salon link
                </p>
                <p className="font-mono mt-1 truncate text-xs text-[#053327]">{shareUrl}</p>
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="atelier-btn font-ui mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#064E3B] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FDF7EC]"
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                  {copiedShare ? 'Share link copied' : 'Copy read-only link'}
                </button>
              </div>

              {statusMessage && (
                <p className="font-ui text-xs text-[#064E3B]" role="status">
                  {statusMessage}
                </p>
              )}
              {errorMessage && (
                <div className="font-ui rounded-[4px] border border-[#B8442A]/30 bg-[#B8442A]/10 px-3.5 py-2.5 text-xs text-[#8C2B16]">
                  {errorMessage}
                </div>
              )}

              <div className="font-ui flex flex-wrap items-center justify-between gap-3 border-t border-[#064E3B]/12 pt-4 text-xs">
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
              {/* Editorial underlined tab switcher */}
              <div className="font-ui mt-4 flex items-center gap-6 border-b border-[#064E3B]/12 text-xs font-semibold uppercase tracking-[0.14em]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMessage(null);
                  }}
                  className={`relative pb-2.5 transition ${
                    mode === 'register' ? 'text-[#053327]' : 'text-[#3B5F52] hover:text-[#053327]'
                  }`}
                >
                  Create room
                  {mode === 'register' ? (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#064E3B]" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMessage(null);
                  }}
                  className={`relative pb-2.5 transition ${
                    mode === 'signin' ? 'text-[#053327]' : 'text-[#3B5F52] hover:text-[#053327]'
                  }`}
                >
                  Sign in
                  {mode === 'signin' ? (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#064E3B]" />
                  ) : null}
                </button>
              </div>

              <div className="mt-4">
                <h2 className="font-display text-3xl font-normal tracking-tight text-[#053327]">
                  {mode === 'register' ? 'Open your private archive' : 'Enter your screening room'}
                </h2>
                <p className="font-ui mt-1 text-xs leading-relaxed text-[#3B5F52]">
                  {mode === 'register'
                    ? 'Claim a personal collector handle so films, anime, series, ratings, and notes sync across devices.'
                    : 'Enter your collector handle and passphrase to unlock your synced shelf.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="font-ui mt-5 space-y-4">
                <label className="folio-ink-field block border-b border-[#064E3B]/22 pb-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#3B5F52]">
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
                    pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{1,23}"
                    placeholder="e.g. aanya"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className="mt-1 w-full bg-transparent py-1 text-base text-[#053327] placeholder:text-[#3B5F52]/45 focus:outline-none"
                  />
                </label>
                <p className="font-mono -mt-2 text-[11px] text-[#3B5F52]">
                  {cleanPreviewHandle
                    ? `Public link: opium / ?u=${cleanPreviewHandle}`
                    : '2 to 24 chars (letters, numbers, hyphens, underscores)'}
                </p>

                {mode === 'register' && (
                  <label className="folio-ink-field block border-b border-[#064E3B]/22 pb-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#3B5F52]">
                      Display name (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="Shown on your room card"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      className="mt-1 w-full bg-transparent py-1 text-base text-[#053327] placeholder:text-[#3B5F52]/45 focus:outline-none"
                    />
                  </label>
                )}

                <div className="folio-ink-field relative border-b border-[#064E3B]/22 pb-1.5">
                  <label htmlFor="folio-passphrase" className="font-mono block text-[10px] uppercase tracking-[0.16em] text-[#3B5F52]">
                    Passphrase
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="folio-passphrase"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="w-full bg-transparent py-1 text-base text-[#053327] placeholder:text-[#3B5F52]/45 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide passphrase' : 'Show passphrase'}
                      className="inline-flex min-h-[28px] items-center gap-1 px-1.5 text-[11px] text-[#3B5F52] hover:text-[#053327]"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-[4px] border border-[#064E3B]/14 bg-[#F4DFBA]/60 px-3.5 py-2.5">
                    <input
                      type="checkbox"
                      checked={includeSampleClassics}
                      onChange={(event) => setIncludeSampleClassics(event.target.checked)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition ${
                        includeSampleClassics
                          ? 'border-[#064E3B] bg-[#064E3B] text-[#FDF7EC]'
                          : 'border-[#064E3B]/35 bg-[#FDF7EC]'
                      }`}
                    >
                      {includeSampleClassics && <Check className="h-3 w-3" />}
                    </span>
                    <span className="text-xs leading-relaxed text-[#053327]">
                      Include curated starter classics (world, Telugu &amp; devotional films, editable anytime).
                    </span>
                  </label>
                )}

                {errorMessage && (
                  <div className="rounded-[4px] border border-[#B8442A]/30 bg-[#B8442A]/10 px-3.5 py-2.5 text-xs text-[#8C2B16]">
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
                      ? 'Issuing folio...'
                      : 'Unlocking room...'
                    : mode === 'register'
                      ? 'Create personal room'
                      : 'Sign in'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
