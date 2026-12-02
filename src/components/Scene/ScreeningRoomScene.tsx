import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, Plus, SkipForward } from 'lucide-react';
import { useLibrarySnapshot, libraryStore } from '@/data/libraryStore';
import type { ShelfFilm } from '@/data/types';
import { buildShelfFilms } from '@/lib/filters';
import { resolveBackdropImageSrc, scheduleIdlePaletteExtraction } from '@/lib/palette';
import { sensory, type GalleryAudioSnapshot } from '@/lib/sensory';
import { MediaHolder } from '@/components/Scene/MediaHolder';

export type RoomLayer = 'room' | 'index' | 'journal' | 'log' | 'archive';

export interface ScreeningRoomSceneProps {
  isReadOnly: boolean;
  activeLayer: RoomLayer;
  onSelectLayer: (layer: RoomLayer) => void;
  onOpenAccount?: () => void;
  focusFilmId?: string | null;
  onClearFocusFilm?: () => void;
}

export function ScreeningRoomScene({
  isReadOnly,
  activeLayer,
  onSelectLayer,
  onOpenAccount,
  focusFilmId,
  onClearFocusFilm,
}: ScreeningRoomSceneProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const [collectionScope, setCollectionScope] = useState<'watched' | 'watchlist'>('watched');

  const entries = useMemo<ShelfFilm[]>(() => {
    const all = buildShelfFilms(snapshot.films, snapshot.watches);
    return all
      .filter((entry) => entry.film.status === collectionScope)
      .sort((a, b) => {
        const aDate = a.latestWatch?.watchedAt ?? a.film.createdAt;
        const bDate = b.latestWatch?.watchedAt ?? b.film.createdAt;
        return bDate.localeCompare(aDate);
      });
  }, [snapshot.films, snapshot.watches, collectionScope]);

  const [targetIndex, setTargetIndex] = useState(0);
  const [smoothIndex, setSmoothIndex] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [discSlidOut, setDiscSlidOut] = useState(false);
  const [flippedBack, setFlippedBack] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900,
  );
  const [audioState, setAudioState] = useState<GalleryAudioSnapshot>(() => sensory.getState());

  useEffect(() => {
    const cleanupAudio = sensory.initGalleryAudio();
    const unsubscribe = sensory.subscribe(setAudioState);
    return () => {
      unsubscribe();
      cleanupAudio();
    };
  }, []);

  useEffect(() => {
    sensory.setRoomFocusDuck(Boolean(inspectedId) || activeLayer !== 'room');
  }, [inspectedId, activeLayer]);

  const smoothRef = useRef(0);
  const targetRef = useRef(0);
  const prevCenterRef = useRef(0);
  const dragEndedAtRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    startTarget: number;
    lastDetent: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const updateSize = () => {
      setIsMobile(window.innerWidth < 768);
      setViewportHeight(window.innerHeight);
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const stageScale =
    !isMobile && viewportHeight < 740
      ? Math.max(0.66, Math.min(1, (viewportHeight - 175) / 515))
      : isMobile && viewportHeight < 680
        ? Math.max(0.76, Math.min(1, (viewportHeight - 190) / 420))
        : 1;

  useEffect(() => {
    if (!focusFilmId) return;
    const targetFilm = snapshot.films.find((f) => f.id === focusFilmId);
    if (targetFilm && targetFilm.status !== collectionScope) {
      setCollectionScope(targetFilm.status);
    }
    const idx = entries.findIndex((item) => item.film.id === focusFilmId);
    if (idx >= 0) {
      setTargetIndex(idx);
      setInspectedId(focusFilmId);
      setDiscSlidOut(true);
      setFlippedBack(false);
      onClearFocusFilm?.();
    }
  }, [focusFilmId, entries, snapshot.films, collectionScope, onClearFocusFilm]);

  useEffect(() => {
    const cleanups = snapshot.films
      .filter((film) => film.posterPath && !film.paletteExtracted)
      .slice(0, 6)
      .map((film) => scheduleIdlePaletteExtraction(film));
    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [snapshot.films]);

  const maxIndex = Math.max(0, entries.length - 1);

  const clampTarget = useCallback(
    (next: number) => Math.max(0, Math.min(maxIndex, next)),
    [maxIndex],
  );

  useEffect(() => {
    targetRef.current = clampTarget(targetIndex);
  }, [targetIndex, clampTarget]);

  useEffect(() => {
    let rafId = 0;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const tick = () => {
      const target = targetRef.current;
      const current = smoothRef.current;
      const diff = target - current;

      if (reduced || Math.abs(diff) < 0.002) {
        if (current !== target) {
          smoothRef.current = target;
          setSmoothIndex(target);
        }
      } else {
        const lerpRate = dragRef.current?.moved ? 0.45 : 0.14;
        const next = current + diff * lerpRate;
        smoothRef.current = next;
        setSmoothIndex(next);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const closeInspection = useCallback(() => {
    setInspectedId(null);
    setDiscSlidOut(false);
    setFlippedBack(false);
  }, []);

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (activeLayer !== 'room' || inspectedId || maxIndex === 0) return;
      const dominant = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (Math.abs(dominant) < 2) return;
      setTargetIndex((prev) => clampTarget(Math.round((prev + dominant * 0.006) * 100) / 100));
    },
    [activeLayer, inspectedId, maxIndex, clampTarget],
  );

  useEffect(() => {
    if (inspectedId || activeLayer !== 'room' || dragRef.current) return;
    const timer = window.setTimeout(() => {
      if (dragRef.current) return;
      setTargetIndex((prev) => clampTarget(Math.round(prev)));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [targetIndex, inspectedId, activeLayer, clampTarget]);

  useEffect(() => {
    if (activeLayer !== 'room') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (event.key === 'Escape' && inspectedId) {
        event.preventDefault();
        closeInspection();
        return;
      }

      if (inspectedId) {
        if (event.key === ' ') {
          event.preventDefault();
          setFlippedBack((prev) => !prev);
        } else if (event.key.toLowerCase() === 'd') {
          event.preventDefault();
          setDiscSlidOut((prev) => !prev);
        }
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setTargetIndex((prev) => clampTarget(Math.round(prev) + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setTargetIndex((prev) => clampTarget(Math.round(prev) - 1));
      } else if (event.key === 'Enter') {
        const focal = entries[Math.round(targetRef.current)];
        if (focal) {
          event.preventDefault();
          setInspectedId(focal.film.id);
          setDiscSlidOut(true);
          setFlippedBack(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLayer, inspectedId, closeInspection, clampTarget, entries]);

  const roundedCenterIndex = Math.max(0, Math.min(maxIndex, Math.round(smoothIndex)));

  useEffect(() => {
    if (prevCenterRef.current !== roundedCenterIndex) {
      prevCenterRef.current = roundedCenterIndex;
      sensory.hapticStep();
    }
  }, [roundedCenterIndex]);

  const focalEntry = entries[roundedCenterIndex] ?? null;
  const inspectedEntry = inspectedId
    ? entries.find((item) => item.film.id === inspectedId) ?? null
    : null;
  const activeEntry = inspectedEntry ?? focalEntry;
  const backdropUrl = inspectedEntry ? resolveBackdropImageSrc(inspectedEntry.film, 'w1280') : undefined;

  const spacingPx = isMobile ? 214 : 338;

  const finishStageDrag = useCallback(
    (clientX?: number) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;

      if (!drag.moved) {
        setTargetIndex((prev) => clampTarget(Math.round(prev)));
        return;
      }

      dragEndedAtRef.current = Date.now();
      const totalDx = (clientX ?? drag.lastX) - drag.startX;
      const velocity = drag.velocityX;
      const baseIndex = Math.round(drag.startTarget);
      const draggedDelta = -totalDx / spacingPx;

      let nextIndex = Math.round(drag.startTarget + draggedDelta);
      // Ensure quick mobile thumb flicks or intentional swipes always advance cleanly
      if (nextIndex === baseIndex) {
        if (velocity < -0.22 || totalDx < -36) {
          nextIndex = baseIndex + 1;
        } else if (velocity > 0.22 || totalDx > 36) {
          nextIndex = baseIndex - 1;
        }
      } else if (Math.abs(velocity) > 1.35) {
        const momentumBoost = velocity < 0 ? 1 : -1;
        nextIndex += momentumBoost;
      }

      setTargetIndex(clampTarget(nextIndex));
    },
    [clampTarget, spacingPx],
  );

  return (
    <div
      onWheel={handleWheel}
      onPointerDown={(event) => {
        if (activeLayer !== 'room' || inspectedId) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const targetEl = event.target as HTMLElement | null;
        if (targetEl?.closest('header, footer, nav, a, input, textarea, select')) return;

        const now = performance.now();
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          lastX: event.clientX,
          lastTime: now,
          velocityX: 0,
          startTarget: targetRef.current,
          lastDetent: Math.round(targetRef.current),
          moved: false,
        };
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId || activeLayer !== 'room' || inspectedId) {
          return;
        }
        const now = performance.now();
        const dt = Math.max(8, now - drag.lastTime);
        const instantVel = (event.clientX - drag.lastX) / dt;
        drag.velocityX = drag.velocityX * 0.45 + instantVel * 0.55;
        drag.lastX = event.clientX;
        drag.lastTime = now;

        const dx = event.clientX - drag.startX;
        if (!drag.moved && Math.abs(dx) > 8) {
          drag.moved = true;
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Ignore synthetic pointer events without active pointer id
          }
        }
        if (drag.moved) {
          const next = clampTarget(drag.startTarget - dx / spacingPx);
          const nextDetent = Math.round(next);
          if (nextDetent !== drag.lastDetent) {
            drag.lastDetent = nextDetent;
            prevCenterRef.current = nextDetent;
            sensory.hapticDetent();
          }
          setTargetIndex(next);
        }
      }}
      onPointerUp={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          finishStageDrag(event.clientX);
        }
      }}
      onPointerCancel={(event) => {
        if (dragRef.current?.pointerId === event.pointerId) {
          finishStageDrag(event.clientX);
        }
      }}
      className="relative flex h-dvh w-full flex-col justify-between overflow-hidden bg-void px-4 pt-3 pb-3 sm:px-6 sm:py-4 md:px-10 md:py-5"
    >
      {/* Sunlit Warm Cream Atelier Ambient Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 74% 58% at 50% 42%, rgba(255, 249, 238, 0.72) 0%, rgba(248, 231, 201, 0.4) 55%, #edd5ad 100%)',
        }}
      />

      {/* Widescreen TMDB Backdrop subtly tinted into Cream & Emerald when inspecting */}
      {backdropUrl ? (
        <div
          aria-hidden="true"
          className="backdrop-cinema-bleed pointer-events-none fixed inset-0 z-0 opacity-22"
        >
          <img
            src={backdropUrl}
            alt=""
            className="h-full w-full scale-105 object-cover blur-sm"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(248, 231, 201, 0.42) 0%, rgba(248, 231, 201, 0.92) 72%, #F8E7C9 100%)',
            }}
          />
        </div>
      ) : null}

      {/* Warm Cream Floor Plane (clean, zero horizontal bar below discs) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[36vh]"
        style={{
          backgroundColor: 'var(--salon-cream-floor)',
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 52%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 52%)',
        }}
      />

      {/* Couture Cream & Emerald Masthead Header */}
      <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          {inspectedEntry ? (
            <button
              type="button"
              onClick={closeInspection}
              className="inline-flex min-h-[44px] items-center gap-2 text-lg text-ivory hover:opacity-75"
            >
              <ArrowLeft className="h-4 w-4 text-emerald" strokeWidth={1.75} aria-hidden="true" />
              <span>Back to room</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectLayer('room')}
              className="text-2xl tracking-[0.06em] text-ivory hover:opacity-80 md:text-3xl"
            >
              OPIUM
            </button>
          )}

          {activeLayer === 'room' && !inspectedEntry ? (
            <div className="flex items-baseline gap-4 text-sm">
              <button
                type="button"
                onClick={() => {
                  sensory.hapticStep();
                  setCollectionScope('watched');
                  setTargetIndex(0);
                }}
                className={
                  collectionScope === 'watched'
                    ? 'min-h-[44px] font-medium text-emerald underline decoration-emerald underline-offset-8'
                    : 'min-h-[44px] text-ash hover:text-ivory'
                }
              >
                Watched
              </button>
              <button
                type="button"
                onClick={() => {
                  sensory.hapticStep();
                  setCollectionScope('watchlist');
                  setTargetIndex(0);
                }}
                className={
                  collectionScope === 'watchlist'
                    ? 'min-h-[44px] font-medium text-emerald underline decoration-emerald underline-offset-8'
                    : 'min-h-[44px] text-ash hover:text-ivory'
                }
              >
                Watchlist
              </button>
            </div>
          ) : null}
        </div>

        <nav aria-label="Room views" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:gap-6 sm:text-sm md:text-base">
          {(
            [
              { id: 'room', label: 'Room' },
              { id: 'index', label: 'Index' },
              { id: 'journal', label: 'Journal' },
              { id: 'archive', label: 'Archive' },
            ] as const
          ).map((item) => {
            const active = activeLayer === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectLayer(item.id)}
                className={
                  active
                    ? 'min-h-[44px] text-ivory underline decoration-emerald decoration-2 underline-offset-8'
                    : 'min-h-[44px] text-ash hover:text-ivory'
                }
              >
                {item.label}
              </button>
            );
          })}

          {isReadOnly ? (
            <div className="flex items-center gap-3 text-xs">
              <span className="italic text-ash">
                {snapshot.publicOwner
                  ? `@${snapshot.publicOwner.username}'s archive (read-only)`
                  : 'Read-only'}
              </span>
              <a href="?" className="atelier-btn font-ui text-xs font-medium">
                Add your own movies
              </a>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {onOpenAccount ? (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="min-h-[44px] rounded-full border border-emerald/25 px-3.5 py-1.5 text-xs font-medium text-ivory transition hover:border-emerald/55 hover:bg-emerald/10"
                >
                  {snapshot.currentUser ? `@${snapshot.currentUser.username}` : 'Sign in'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onSelectLayer('log')}
                className="atelier-btn font-ui text-sm font-medium"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Add movies</span>
              </button>
            </div>
          )}
        </nav>
      </header>

      {/* Curved 3D Floating Movie Book Stage */}
      <section
        aria-label="Films floating in curved space"
        className="cinema-stage relative z-10 flex min-h-0 flex-1 items-center justify-center"
        style={{ touchAction: inspectedId ? 'pan-y' : 'none' }}
        onClick={(event) => {
          if (inspectedId && event.target === event.currentTarget) {
            closeInspection();
          }
        }}
      >
        {entries.length === 0 ? (
          <div className="space-y-4 text-center">
            <p className="text-2xl text-ash">
              {collectionScope === 'watchlist'
                ? 'Your watchlist is quiet right now.'
                : 'No watched films in this room yet.'}
            </p>
            {!isReadOnly ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectLayer('log')}
                  className="atelier-btn font-ui text-sm font-medium"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Add your first film</span>
                </button>
                {collectionScope === 'watched' ? (
                  <button
                    type="button"
                    onClick={() => {
                      void libraryStore.loadSampleArchiveManually();
                    }}
                    className="min-h-[44px] rounded-full border border-emerald/25 px-4 py-2 text-xs font-medium text-ivory transition hover:border-emerald/60"
                  >
                    Load starter classics
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className="relative h-full max-h-[500px] min-h-[240px] w-full max-w-[1440px] origin-center transition-transform duration-150"
            style={stageScale < 1 ? { transform: `scale(${stageScale.toFixed(3)})` } : undefined}
          >
            {entries.map((entry, index) => {
              const delta = index - smoothIndex;
              if (Math.abs(delta) > 4.4) {
                return null;
              }

              const isInspected = inspectedId === entry.film.id;
              const isAnyInspected = inspectedId !== null;
              const isCenter = Math.abs(delta) < 0.35;

              const tx = isInspected ? 0 : delta * spacingPx;
              const ty = isInspected ? -14 : Math.pow(Math.abs(delta), 1.35) * 10;
              const tz = isInspected
                ? 56
                : isAnyInspected
                  ? -280
                  : -Math.pow(Math.abs(delta), 1.35) * 118;
              const ry = isInspected
                ? 0
                : -Math.sign(delta) * Math.min(28, Math.pow(Math.abs(delta), 1.1) * 12);
              const scale = isInspected
                ? isMobile
                  ? 1.0
                  : 1.04
                : Math.max(0.76, 1 - Math.abs(delta) * 0.08);
              const opacity = isInspected
                ? 1
                : isAnyInspected
                  ? 0.08
                  : Math.max(0.32, 1 - Math.pow(Math.abs(delta), 1.15) * 0.22);
              const blurPx = isInspected
                ? 0
                : isAnyInspected
                  ? 4
                  : isMobile || Math.abs(delta) < 0.38
                    ? 0
                    : Math.min(2.0, (Math.abs(delta) - 0.38) * 0.65);

              return (
                <div
                  key={entry.film.id}
                  onMouseEnter={() => setHoveredId(entry.film.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === entry.film.id ? null : prev))}
                  className="holder-shell absolute top-1/2 left-1/2"
                  style={{
                    zIndex: isInspected ? 50 : 30 - Math.round(Math.abs(delta) * 5),
                    opacity,
                    filter: blurPx > 0.1 ? `blur(${blurPx.toFixed(1)}px)` : 'none',
                    transform: `translate3d(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px), ${tz.toFixed(1)}px) rotateY(${ry.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                    pointerEvents: isAnyInspected && !isInspected ? 'none' : 'auto',
                  }}
                >
                  <MediaHolder
                    entry={entry}
                    isCenter={isCenter || isInspected}
                    isHovered={hoveredId === entry.film.id}
                    isInspected={isInspected}
                    discSlidOut={isInspected && discSlidOut}
                    flippedBack={isInspected && flippedBack}
                    isReadOnly={isReadOnly}
                    onSelectOrInspect={() => {
                      if (dragRef.current?.moved || Date.now() - dragEndedAtRef.current < 110) return;
                      if (Math.round(targetRef.current) !== index) {
                        setTargetIndex(index);
                      } else {
                        sensory.hapticInspect();
                        setInspectedId(entry.film.id);
                        setDiscSlidOut(true);
                        setFlippedBack(false);
                      }
                    }}
                    onToggleDisc={() => {
                      sensory.hapticDisc();
                      setDiscSlidOut((prev) => !prev);
                    }}
                    onToggleFlip={() => {
                      sensory.hapticFlip();
                      setFlippedBack((prev) => !prev);
                    }}
                    onAfterDelete={closeInspection}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Deep Emerald Typography Title Plate on Cream Floor */}
      <footer className="relative z-20 flex shrink-0 flex-col items-center justify-end pt-1 text-center">
        {activeEntry ? (
          <div className="max-w-3xl space-y-1.5">
            {activeEntry.film.tagline && inspectedEntry ? (
              <p className="text-sm italic text-tungsten md:text-base">
                {activeEntry.film.tagline}
              </p>
            ) : null}

            <h2
              className="text-ivory"
              style={{
                fontSize: 'clamp(1.75rem, 4.9vw, 4.25rem)',
                lineHeight: 0.98,
                letterSpacing: '-0.03em',
              }}
            >
              {activeEntry.film.title}
            </h2>

            <p className="text-base text-ash md:text-lg">
              {[
                activeEntry.film.director,
                activeEntry.film.year ? String(activeEntry.film.year) : null,
                activeEntry.film.runtime ? `${activeEntry.film.runtime} min` : null,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>

            {inspectedEntry ? (
              <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-base">
                <button
                  type="button"
                  onClick={() => setDiscSlidOut((prev) => !prev)}
                  className="min-h-[44px] text-ivory underline decoration-emerald/45 underline-offset-8 hover:text-emerald"
                >
                  {discSlidOut ? 'Tuck disc inside' : 'Slide disc out'}
                </button>
                <button
                  type="button"
                  onClick={() => setFlippedBack((prev) => !prev)}
                  className="min-h-[44px] text-ivory underline decoration-emerald/45 underline-offset-8 hover:text-emerald"
                >
                  {flippedBack ? 'Front cover' : 'Turn book over'}
                </button>
                <button
                  type="button"
                  onClick={closeInspection}
                  className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-emerald hover:opacity-75"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Back</span>
                </button>
              </div>
            ) : entries.length > 1 ? (
              <div
                aria-label="Shelf film markers"
                className="flex flex-wrap items-center justify-center gap-1.5 px-16 pt-2 sm:px-0"
              >
                {entries.slice(0, 24).map((item, idx) => {
                  const isCurrent = idx === roundedCenterIndex;
                  return (
                    <button
                      key={item.film.id}
                      type="button"
                      onClick={() => setTargetIndex(idx)}
                      aria-label={`Jump to ${item.film.title}`}
                      className="flex min-h-[28px] items-center px-1"
                    >
                      <span
                        className="block rounded-full transition-all duration-300"
                        style={{
                          width: isCurrent ? '20px' : '4px',
                          height: '4px',
                          backgroundColor: isCurrent ? '#064E3B' : 'rgba(6, 78, 59, 0.28)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </footer>

      {/* Discreet Cream/Emerald gallery audio pill (corner-anchored, loudness-matched across 4 tracks) */}
      <div
        aria-label="Gallery soundtrack"
        className="font-ui fixed right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-full border border-emerald/25 bg-[#F8E7C9]/92 px-2.5 py-1 text-xs text-ivory shadow-sm backdrop-blur-md sm:right-8 sm:bottom-6 sm:py-1.5"
      >
        <button
          type="button"
          onClick={() => void sensory.toggleMusic()}
          aria-label={audioState.playing && !audioState.muted ? 'Pause salon audio' : 'Play salon audio'}
          className="inline-flex min-h-[28px] items-center gap-1.5 px-1 font-medium transition hover:text-emerald"
        >
          {audioState.playing && !audioState.muted ? (
            <Pause className="h-3 w-3 shrink-0 text-emerald" aria-hidden="true" />
          ) : (
            <Play className="h-3 w-3 shrink-0 text-emerald" aria-hidden="true" />
          )}
          <span
            aria-hidden="true"
            className="flex items-end gap-[2px]"
            style={{ height: '10px' }}
          >
            <span
              className={`w-[2px] rounded-full bg-emerald transition-all duration-500 ${
                audioState.playing && !audioState.muted ? 'h-[9px] animate-pulse' : 'h-[3px] opacity-40'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-emerald transition-all duration-700 ${
                audioState.playing && !audioState.muted ? 'h-[6px] animate-pulse' : 'h-[3px] opacity-40'
              }`}
            />
          </span>
          <span className="hidden max-w-[155px] truncate sm:inline">{audioState.trackTitle}</span>
        </button>
        <button
          type="button"
          onClick={() => void sensory.nextTrack()}
          aria-label={`Next track (${audioState.trackTitle})`}
          className="inline-flex min-h-[28px] items-center rounded-full px-1 text-ash transition hover:text-emerald"
        >
          <SkipForward className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
