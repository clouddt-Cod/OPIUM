import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, RefreshCw, Share2 } from 'lucide-react';
import { libraryStore, useLibrarySnapshot } from '@/data/libraryStore';
import { computeLibraryStats } from '@/lib/stats';

export interface ArchiveOverlayProps {
  isReadOnly: boolean;
  onClose: () => void;
  onOpenAccount?: () => void;
}

export function ArchiveOverlay({ isReadOnly, onClose, onOpenAccount }: ArchiveOverlayProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [curatorDraft, setCuratorDraft] = useState(snapshot.settings.ownerName || 'OPIUM Archive');
  const [copiedShare, setCopiedShare] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showUtilities, setShowUtilities] = useState(false);

  useEffect(() => {
    setCuratorDraft(snapshot.settings.ownerName || 'OPIUM Archive');
  }, [snapshot.settings.ownerName]);

  const stats = useMemo(
    () => computeLibraryStats(snapshot.films, snapshot.watches),
    [snapshot.films, snapshot.watches],
  );

  const publicShareQuery = snapshot.currentUser
    ? `?u=${encodeURIComponent(snapshot.currentUser.username)}`
    : '?view=public';

  const publicShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/${publicShareQuery}`
      : publicShareQuery;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(publicShareUrl);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      setFeedback(`Share link: ${publicShareUrl}`);
    }
  };

  const handleExport = async () => {
    const json = await libraryStore.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `screening-room-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('Exported archive JSON.');
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const result = await libraryStore.restoreBackup(await file.text());
      setFeedback(`Restored ${result.filmsRestored} films and ${result.watchesRestored} screenings.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to restore backup.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      await libraryStore.enqueueAllActiveForSync();
      const syncResult = await libraryStore.syncNow();
      setFeedback(`Synced ${syncResult.synced} records to your cloud archive (seq ${syncResult.latestSeq}).`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to sync right now.');
    } finally {
      setSyncingNow(false);
    }
  };

  const handleSignOut = async () => {
    await libraryStore.logoutAccount();
    setFeedback('Signed out of cloud account. Local archive stays on this device.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Archive Monograph and Sharing"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-6 py-8 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-4xl space-y-12">
        <div className="flex items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 text-base text-ash hover:text-ivory"
            >
              <ArrowLeft className="h-4 w-4 text-emerald" strokeWidth={1.75} aria-hidden="true" />
              <span>Back</span>
            </button>
            <h2 className="text-4xl tracking-tight text-ivory md:text-5xl">Archive &amp; Taste</h2>
          </div>
        </div>

        {/* Monograph Numbers */}
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          <div>
            <p className="text-5xl text-ivory tabular-nums">{stats.watchedFilms}</p>
            <p className="font-ui mt-1 text-xs text-ash">
              Watched films{stats.watchlistFilms > 0 ? ` (${stats.watchlistFilms} watchlist)` : ''}
            </p>
          </div>
          <div>
            <p className="text-3xl text-ivory tabular-nums sm:text-5xl">{stats.formattedRuntime}</p>
            <p className="font-ui mt-1 text-xs text-ash">
              Screen time{stats.rewatchCount > 0 ? ` (${stats.rewatchCount} rewatches)` : ''}
            </p>
          </div>
          <div>
            <p className="text-5xl text-tungsten tabular-nums">
              {stats.averageRating !== null ? stats.averageRating.toFixed(1) : '0.0'}
            </p>
            <p className="font-ui mt-1 text-xs text-ash">
              Mean rating ({stats.ratedCount} rated)
            </p>
          </div>
          <div>
            <p className="text-5xl text-ember tabular-nums">{stats.favoriteCount}</p>
            <p className="font-ui mt-1 text-xs text-ash">Favorites</p>
          </div>
        </div>

        {/* Taste Profile + Language Counts */}
        <div className="font-ui grid gap-8 border-t border-emerald/15 pt-8 sm:grid-cols-3">
          <div className="space-y-2.5">
            <h3 className="font-display text-2xl text-ivory">Favorite genres</h3>
            {stats.topGenres.map((item) => (
              <div key={item.label} className="flex items-baseline justify-between text-sm">
                <span className="text-ash">{item.label}</span>
                <span className="text-ivory tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h3 className="font-display text-2xl text-ivory">Most watched directors</h3>
            {stats.topDirectors.map((item) => (
              <div key={item.label} className="flex items-baseline justify-between text-sm">
                <span className="text-ash">{item.label}</span>
                <span className="text-ivory tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h3 className="font-display text-2xl text-ivory">Languages ({stats.totalFilms})</h3>
            {stats.languageBreakdown.map((item) => (
              <div key={item.label} className="flex items-baseline justify-between text-sm">
                <span className="text-ash">{item.label}</span>
                <span className="text-ivory tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Share Taste + Sync + Backup */}
        {!isReadOnly ? (
          <div className="font-ui space-y-8 border-t border-emerald/15 pt-8 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl text-ivory">Share your taste</h3>
                <p className="text-ash">
                  Friends get a read-only screening salon without edit controls or private notes.{' '}
                  {snapshot.currentUser
                    ? `Your public handle link is /?u=${snapshot.currentUser.username}.`
                    : 'Sign in for a personal /?u=handle link, or preview with /?view=public.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="atelier-btn font-ui text-sm font-medium"
                >
                  {copiedShare ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copiedShare ? 'Share link copied' : 'Copy share link'}</span>
                </button>
                <a
                  href={publicShareQuery}
                  className="inline-flex min-h-[44px] items-center text-ash underline underline-offset-8 hover:text-ivory"
                >
                  Preview public room
                </a>
              </div>
            </div>

            {/* Room title + Multi-user Cloud Account & Sync */}
            <div className="grid gap-8 sm:grid-cols-2">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await libraryStore.updateSettings({
                    heroHeading: 'OPIUM',
                    ownerName: curatorDraft.trim() || 'OPIUM Archive',
                  });
                  setFeedback('Updated curator name.');
                }}
                className="space-y-2"
              >
                <label htmlFor="room-heading-input" className="block text-xs text-ash">
                  Curator name (keeps OPIUM brand title)
                </label>
                <div className="flex items-baseline gap-4 border-b border-emerald/25 pb-1">
                  <input
                    id="room-heading-input"
                    type="text"
                    value={curatorDraft}
                    onChange={(e) => setCuratorDraft(e.target.value)}
                    className="min-h-[40px] flex-1 bg-transparent text-ivory focus:outline-none"
                  />
                  <button type="submit" className="min-h-[40px] px-1 font-medium text-emerald underline underline-offset-4">
                    Save
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <span className="block text-xs text-ash">
                  Personal room &amp; phone sync
                </span>
                {snapshot.currentUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald/25 pb-2">
                    <div>
                      <p className="font-medium text-ivory">
                        @{snapshot.currentUser.username}
                        {snapshot.currentUser.displayName !== snapshot.currentUser.username
                          ? ` (${snapshot.currentUser.displayName})`
                          : ''}
                      </p>
                      <p className="text-xs text-ash">
                        {snapshot.pendingOutboxCount > 0
                          ? `${snapshot.pendingOutboxCount} changes waiting to sync`
                          : `Synced (seq ${snapshot.lastSyncSeq})`}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        disabled={syncingNow}
                        onClick={handleSyncNow}
                        className="inline-flex min-h-[40px] items-center gap-1.5 font-medium text-emerald underline underline-offset-4 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                        {syncingNow ? 'Syncing' : 'Sync now'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="inline-flex min-h-[40px] items-center text-xs text-ash underline underline-offset-4 hover:text-ivory"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald/25 pb-2">
                    <span className="text-xs text-ash">
                      Create a handle or sign in to sync across phones and browsers.
                    </span>
                    {onOpenAccount ? (
                      <button
                        type="button"
                        onClick={onOpenAccount}
                        className="font-medium text-emerald underline underline-offset-4"
                      >
                        Create room / Sign in
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowUtilities((prev) => !prev)}
                aria-expanded={showUtilities}
                className="inline-flex min-h-[40px] items-center text-left text-xs font-medium text-ash underline decoration-emerald/30 underline-offset-4 hover:text-ivory"
              >
                {showUtilities ? 'Hide shelf backup & data tools' : 'Shelf backup & data tools (JSON export, restore, reset)'}
              </button>

              {showUtilities ? (
                <div className="flex flex-wrap items-center gap-6 rounded-[6px] border border-emerald/15 bg-[#F4DFBA]/40 px-4 py-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await libraryStore.loadSampleArchiveManually();
                      setFeedback('Loaded curated starter classics onto your shelf.');
                    }}
                    className="min-h-[44px] text-ivory underline decoration-emerald/40 underline-offset-8 hover:text-emerald"
                  >
                    Load starter classics
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="min-h-[44px] text-ivory underline decoration-emerald/40 underline-offset-8 hover:text-emerald"
                  >
                    Export JSON backup
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImport}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] text-ivory underline decoration-emerald/40 underline-offset-8 hover:text-emerald"
                  >
                    Restore JSON
                  </button>

                  {confirmClear ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await libraryStore.clearAllData();
                        setConfirmClear(false);
                        setFeedback('Cleared local archive.');
                      }}
                      className="min-h-[44px] text-ember underline underline-offset-8"
                    >
                      Confirm clear all
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="min-h-[44px] text-ash hover:text-ember"
                    >
                      Clear local data
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {feedback ? (
              <p className="text-sm text-emerald" role="status">
                {feedback}
              </p>
            ) : null}
          </div>
        ) : null}

        <footer className="font-ui border-t border-emerald/15 pt-6 text-xs text-ash">
          This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability credits JustWatch.
        </footer>
      </div>
    </div>
  );
}
