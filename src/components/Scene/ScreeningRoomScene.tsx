import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, Plus, SkipForward, Sparkles } from 'lucide-react';
import { useLibrarySnapshot, libraryStore } from '@/data/libraryStore';
import type { ShelfFilm } from '@/data/types';
import { buildShelfFilms } from '@/lib/filters';
import { resolveBackdropImageSrc, scheduleIdlePaletteExtraction } from '@/lib/palette';
import { AUDIO_LEVEL_PRESETS, sensory, type GalleryAudioSnapshot } from '@/lib/sensory';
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
  const [tonightPickId, setTonightPickId] = useState<string | null>(null);
  const [isSpinningTonight, setIsSpinningTonight] = useState(false);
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

  const stageRef = useRef<HTMLDivElement | null>(null);
  const smoothRef = useRef(0);
  const targetRef = useRef(0);
  const prevCenterRef = useRef(0);
  const dragEndedAtRef = useRef(0);
  const inspectDiscTimerRef = useRef<number | null>(null);
  const rouletteTimerRef = useRef<number | null>(null);
  const rouletteIntervalRef = useRef<number | null>(null);

  const stopRoulette = useCallback(() => {
    if (rouletteIntervalRef.current !== null) {
      window.clearInterval(rouletteIntervalRef.current);
      rouletteIntervalRef.current = null;
    }
    if (rouletteTimerRef.current !== null) {
      window.clearTimeout(rouletteTimerRef.current);
      rouletteTimerRef.current = null;
    }
    setIsSpinningTonight(false);
  }, []);

  const openInspection = useCallback((filmId: string, startFlipped = false) => {
    stopRoulette();
    if (inspectDiscTimerRef.current !== null) {
      window.clearTimeout(inspectDiscTimerRef.current);
      inspectDiscTimerRef.current = null;
    }
    setInspectedId(filmId);
    setFlippedBack(startFlipped);
    setDiscSlidOut(false);
    if (!startFlipped) {
      inspectDiscTimerRef.current = window.setTimeout(() => {
        inspectDiscTimerRef.current = null;
        setDiscSlidOut(true);
      }, 190);
    }
  }, [stopRoulette]);

  useEffect(() => {
    return () => {
      stopRoulette();
      if (inspectDiscTimerRef.current !== null) {
        window.clearTimeout(inspectDiscTimerRef.current);
      }
    };
  }, [stopRoulette]);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    startTarget: number;
    lastDetent: number;
    axis: 'pending' | 'x' | 'y';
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
      ? Math.max(0.62, Math.min(1, (viewportHeight - 205) / 515))
      : isMobile && viewportHeight < 680
        ? Math.max(0.74, Math.min(1, (viewportHeight - 196) / 420))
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
    setTonightPickId(null);
  }, []);

  const handleSpinTonight = useCallback(() => {
    if (entries.length === 0 || isSpinningTonight) return;
    if (inspectedId) {
      closeInspection();
    }
    if (entries.length === 1) {
      const only = entries[0];
      setTargetIndex(0);
      setTonightPickId(only.film.id);
      sensory.hapticInspect();
      openInspection(only.film.id);
      return;
    }

    stopRoulette();
    setIsSpinningTonight(true);
    setTonightPickId(null);
    const currentIdx = Math.round(targetRef.current);
    let pickIdx = Math.floor(Math.random() * entries.length);
    if (pickIdx === currentIdx) {
      pickIdx = (currentIdx + Math.max(1, Math.floor(entries.length / 3))) % entries.length;
    }

    const chosen = entries[pickIdx];
    const sweepSteps = Math.min(7, Math.max(3, entries.length - 1));
    const direction = pickIdx >= currentIdx ? 1 : -1;
    let step = 0;

    rouletteIntervalRef.current = window.setInterval(() => {
      step += 1;
      if (step < sweepSteps) {
        const hop = (pickIdx - direction * (sweepSteps - step) + entries.length * 4) % entries.length;
        sensory.hapticDetent();
        setTargetIndex(hop);
      } else {
        if (rouletteIntervalRef.current !== null) {
          window.clearInterval(rouletteIntervalRef.current);
          rouletteIntervalRef.current = null;
        }
        sensory.hapticDetent();
        setTargetIndex(pickIdx);
        rouletteTimerRef.current = window.setTimeout(() => {
          setIsSpinningTonight(false);
          setTonightPickId(chosen.film.id);
          sensory.hapticInspect();
          openInspection(chosen.film.id);
        }, 460);
      }
    }, 115);
  }, [entries, isSpinningTonight, inspectedId, closeInspection, stopRoulette, openInspection]);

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
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        handleSpinTonight();
      } else if (event.key === 'Enter' || event.key === ' ' || event.key.toLowerCase() === 'i') {
        const focal = entries[Math.round(targetRef.current)];
        if (focal) {
          event.preventDefault();
          sensory.hapticInspect();
          openInspection(focal.film.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLayer, inspectedId, closeInspection, clampTarget, entries, handleSpinTonight, openInspection]);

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
      ref={stageRef}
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
          startY: event.clientY,
          lastX: event.clientX,
          lastTime: now,
          velocityX: 0,
          startTarget: targetRef.current,
          lastDetent: Math.round(targetRef.current),
          axis: 'pending',
          moved: false,
        };
      }}
      onPointerMove={(event) => {
        if (stageRef.current && event.pointerType !== 'touch') {
          const rect = stageRef.current.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const sx = (((event.clientX - rect.left) / rect.width) * 100).toFixed(1);
            const sy = (((event.clientY - rect.top) / rect.height) * 100).toFixed(1);
            stageRef.current.style.setProperty('--spot-x', `${sx}%`);
            stageRef.current.style.setProperty('--spot-y', `${sy}%`);
          }
        }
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
        const dy = event.clientY - drag.startY;
        if (drag.axis === 'pending' && (Math.abs(dx) > 8 || Math.abs(dy) > 10)) {
          drag.axis = Math.abs(dy) > Math.abs(dx) * 1.35 ? 'y' : 'x';
        }

        if (drag.axis === 'y') {
          if (dy < -46) {
            const focal = entries[Math.round(targetRef.current)];
            dragRef.current = null;
            dragEndedAtRef.current = Date.now();
            if (focal) {
              sensory.hapticInspect();
              openInspection(focal.film.id);
            }
          }
          return;
        }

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
      data-audio-track={audioState.track.id}
      data-audio-active={audioState.playing && !audioState.muted ? 'true' : 'false'}
      className="salon-grain relative flex h-dvh w-full flex-col justify-between overflow-hidden bg-void px-4 pt-3 pb-3 sm:px-6 sm:py-4 md:px-10 md:py-5"
    >
      {/* Overhead Dynamic Gallery Track Spotlight + Sunlit Cotton Paper Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(760px circle at var(--spot-x, 50%) var(--spot-y, 38%), rgba(253, 245, 230, 0.78) 0%, rgba(248, 231, 201, 0) 62%), radial-gradient(ellipse 78% 64% at 50% 42%, rgba(255, 249, 238, 0.65) 0%, rgba(248, 231, 201, 0.35) 55%, #ead0a3 100%)',
        }}
      />

      {/* Subtle 12px Museum Registration Corner Hairlines */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-3 z-0 hidden sm:block md:inset-5">
        <span className="absolute top-0 left-0 h-3 w-3 border-t border-l border-emerald/25" />
        <span className="absolute top-0 right-0 h-3 w-3 border-t border-r border-emerald/25" />
        <span className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-emerald/25" />
        <span className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-emerald/25" />
      </div>

      {/* Per-Track Subtle Candlelight Breath Halo synced gently with audio dynamics */}
      <div
        aria-hidden="true"
        className="salon-candle-halo pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            audioState.track.id === 'days-and-nights'
              ? 'radial-gradient(ellipse 56% 46% at 50% 42%, rgba(6, 78, 59, 0.055) 0%, rgba(234, 182, 92, 0.06) 45%, transparent 74%)'
              : audioState.track.id === 'private-gallery-hours'
                ? 'radial-gradient(ellipse 52% 44% at 50% 42%, rgba(166, 111, 30, 0.095) 0%, transparent 70%)'
                : audioState.track.id === 'midday-at-the-gallery'
                  ? 'radial-gradient(ellipse 58% 48% at 50% 42%, rgba(255, 252, 244, 0.22) 0%, transparent 72%)'
                  : 'radial-gradient(ellipse 52% 44% at 50% 42%, rgba(234, 182, 92, 0.1) 0%, transparent 70%)',
          opacity:
            audioState.playing && !audioState.muted
              ? 'calc(0.55 + var(--audio-breath, 0) * 0.45)'
              : 0.4,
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

      {/* Couture Cream & Emerald Masthead Header (2 crisp rows max on mobile, single row on desktop) */}
      <header className="relative z-30 flex shrink-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-6">
          <div className="flex items-center gap-3 sm:gap-5">
            {inspectedEntry ? (
              <button
                type="button"
                onClick={closeInspection}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-base text-ivory hover:opacity-75 sm:min-h-[44px] sm:text-lg"
              >
                <ArrowLeft className="h-4 w-4 text-emerald" strokeWidth={1.75} aria-hidden="true" />
                <span>Back to room</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectLayer('room')}
                className="text-xl tracking-[0.06em] text-ivory hover:opacity-80 sm:text-2xl md:text-3xl"
              >
                OPIUM
              </button>
            )}

            {activeLayer === 'room' && !inspectedEntry ? (
              <div className="flex items-baseline gap-3 text-xs sm:gap-4 sm:text-sm">
                <button
                  type="button"
                  onClick={() => {
                    sensory.hapticStep();
                    setCollectionScope('watched');
                    setTargetIndex(0);
                  }}
                  className={
                    collectionScope === 'watched'
                      ? 'min-h-[34px] font-medium text-emerald underline decoration-emerald underline-offset-4 sm:min-h-[44px] sm:underline-offset-8'
                      : 'min-h-[34px] text-ash hover:text-ivory sm:min-h-[44px]'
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
                      ? 'min-h-[34px] font-medium text-emerald underline decoration-emerald underline-offset-4 sm:min-h-[44px] sm:underline-offset-8'
                      : 'min-h-[34px] text-ash hover:text-ivory sm:min-h-[44px]'
                  }
                >
                  Watchlist
                </button>
              </div>
            ) : null}
          </div>

          {/* Mobile compact actions pinned on row 1 right so no 3rd row wraps onto the book */}
          {!isReadOnly ? (
            <div className="flex items-center gap-2 sm:hidden">
              {onOpenAccount ? (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="min-h-[32px] rounded-full border border-emerald/25 px-2.5 py-1 text-[11px] font-medium text-ivory"
                >
                  {snapshot.currentUser ? `@${snapshot.currentUser.username}` : 'Sign in'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onSelectLayer('log')}
                aria-label="Add movies"
                className="atelier-btn font-ui !min-h-[32px] !px-3 !py-1 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
          ) : null}
        </div>

        <nav aria-label="Room views" className="flex items-center justify-between gap-2 text-xs sm:justify-start sm:gap-5 sm:text-sm md:text-base">
          <div className="flex items-center gap-4 sm:gap-5">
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
                      ? 'min-h-[32px] text-ivory underline decoration-emerald decoration-2 underline-offset-4 sm:min-h-[44px] sm:underline-offset-8'
                      : 'min-h-[32px] text-ash hover:text-ivory sm:min-h-[44px]'
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {activeLayer === 'room' && !inspectedEntry && entries.length > 0 ? (
            <button
              type="button"
              onClick={handleSpinTonight}
              disabled={isSpinningTonight}
              title="Pick tonight's screening (Shortcut: R)"
              aria-label="Pick tonight's screening"
              className="font-ui inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald/22 bg-[#F8E7C9]/70 px-2.5 text-[11px] font-medium tracking-wide text-ivory transition hover:border-emerald/55 hover:text-emerald disabled:opacity-55 sm:h-9 sm:px-3 sm:text-xs"
            >
              <Sparkles
                className={`h-3.5 w-3.5 text-tungsten ${isSpinningTonight ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isSpinningTonight ? 'Picking...' : 'Tonight'}</span>
            </button>
          ) : null}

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
            <div className="hidden items-center gap-3 sm:flex">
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
                    audioPlaying={audioState.playing && !audioState.muted}
                    isTonightPick={tonightPickId === entry.film.id}
                    onSelectOrInspect={() => {
                      if (dragRef.current?.moved || Date.now() - dragEndedAtRef.current < 110) return;
                      if (Math.round(targetRef.current) !== index) {
                        setTargetIndex(index);
                      } else {
                        sensory.hapticInspect();
                        openInspection(entry.film.id);
                      }
                    }}
                    onDoubleFlip={() => {
                      sensory.hapticFlip();
                      if (isInspected) {
                        setFlippedBack((prev) => !prev);
                      } else {
                        setTargetIndex(index);
                        openInspection(entry.film.id, true);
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
          <div key={activeEntry.film.id} className="max-w-3xl space-y-1.5">
            {tonightPickId === activeEntry.film.id && inspectedEntry ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-tungsten">
                Tonight&apos;s screening pick
              </p>
            ) : activeEntry.film.tagline && inspectedEntry ? (
              <p className="text-sm italic text-tungsten md:text-base">
                {activeEntry.film.tagline}
              </p>
            ) : null}

            <div className="overflow-hidden py-0.5">
              <h2
                className="title-plate-enter text-ivory"
                style={{
                  fontSize: 'clamp(1.4rem, 4.4vw, 4rem)',
                  lineHeight: 0.98,
                  letterSpacing: '-0.03em',
                }}
              >
                {activeEntry.film.title}
              </h2>
            </div>

            <p className="font-ui text-xs tracking-wide text-ash sm:text-sm md:text-base">
              <span className="font-mono mr-2 text-[10px] tracking-[0.16em] text-tungsten tabular-nums">
                NO. {String(activeEntry.catalogNumber).padStart(3, '0')}
              </span>
              {activeEntry.film.director ? (
                <span className="font-display text-sm italic text-ivory/90 sm:text-base md:text-lg">
                  {activeEntry.film.director}
                </span>
              ) : null}
              {[
                activeEntry.film.year ? String(activeEntry.film.year) : null,
                (activeEntry.film.mediaType ?? 'movie') === 'anime'
                  ? 'Anime'
                  : activeEntry.film.mediaType === 'tv'
                    ? 'Series'
                    : null,
                activeEntry.film.episodeCount
                  ? `${activeEntry.film.episodeCount} ep${
                      activeEntry.film.episodeRuntime ? ` · ${activeEntry.film.episodeRuntime}m` : ''
                    }`
                  : activeEntry.film.runtime
                    ? `${activeEntry.film.runtime} min`
                    : null,
              ]
                .filter(Boolean)
                .map((segment) => ` · ${segment}`)
                .join('')}
            </p>

            {inspectedEntry ? (
              <div className="inspect-actions-enter flex flex-wrap items-center justify-center gap-4 pt-2 pb-12 text-base sm:gap-6 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setDiscSlidOut((prev) => !prev)}
                  className="min-h-[44px] text-ivory underline decoration-emerald/45 underline-offset-8 transition-colors hover:text-emerald"
                >
                  {discSlidOut ? 'Tuck disc inside' : 'Slide disc out'}
                </button>
                <button
                  type="button"
                  onClick={() => setFlippedBack((prev) => !prev)}
                  className="min-h-[44px] text-ivory underline decoration-emerald/45 underline-offset-8 transition-colors hover:text-emerald"
                >
                  {flippedBack ? 'Front cover' : 'Turn book over'}
                </button>
                <button
                  type="button"
                  onClick={closeInspection}
                  className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-emerald transition-opacity hover:opacity-75"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Back</span>
                </button>
              </div>
            ) : entries.length > 1 ? (
              <div
                aria-label="Shelf film markers"
                className="flex items-center justify-center gap-1.5 px-16 pt-2 sm:px-0"
              >
                {(() => {
                  const maxDots = 9;
                  const total = entries.length;
                  const windowStart =
                    total <= maxDots
                      ? 0
                      : Math.max(0, Math.min(total - maxDots, roundedCenterIndex - Math.floor(maxDots / 2)));
                  const windowEnd = Math.min(total, windowStart + maxDots);
                  return entries.slice(windowStart, windowEnd).map((item, offset) => {
                    const idx = windowStart + offset;
                    const isCurrent = idx === roundedCenterIndex;
                    const isEdgeFade =
                      (windowStart > 0 && offset === 0) ||
                      (windowEnd < total && offset === windowEnd - windowStart - 1);
                    return (
                      <button
                        key={item.film.id}
                        type="button"
                        onClick={() => setTargetIndex(idx)}
                        aria-label={`Jump to ${item.film.title}`}
                        className="flex min-h-[28px] items-center px-1"
                      >
                        <span
                          className="block rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                          style={{
                            width: isCurrent ? '20px' : isEdgeFade ? '3px' : '4px',
                            height: isEdgeFade ? '3px' : '4px',
                            backgroundColor: isCurrent
                              ? '#064E3B'
                              : isEdgeFade
                                ? 'rgba(6, 78, 59, 0.16)'
                                : 'rgba(6, 78, 59, 0.30)',
                          }}
                        />
                      </button>
                    );
                  });
                })()}
              </div>
            ) : null}
          </div>
        ) : null}
      </footer>

      {/* Discreet Cream/Emerald gallery audio pill (corner-anchored, Web Audio mastered) */}
      <div
        aria-label="Gallery soundtrack"
        className="group font-ui fixed right-3 bottom-3 z-20 inline-flex items-center gap-1 rounded-full border border-emerald/25 bg-void/92 px-2.5 py-1 text-xs text-ivory shadow-sm backdrop-blur-md transition-all duration-300 sm:right-8 sm:bottom-6 sm:py-1.5"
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
            {audioState.playing && !audioState.muted && !audioState.transitioning ? (
              <>
                <span className="audio-reed-1 h-[9px] w-[1.5px] origin-bottom rounded-full bg-emerald" />
                <span className="audio-reed-2 h-[10px] w-[1.5px] origin-bottom rounded-full bg-emerald" />
                <span className="audio-reed-3 h-[7px] w-[1.5px] origin-bottom rounded-full bg-emerald" />
              </>
            ) : (
              <span className="h-[3px] w-[3px] rounded-full bg-emerald/45" />
            )}
          </span>
          <span
            className={`hidden max-w-[155px] truncate transition-opacity duration-500 sm:inline ${
              audioState.transitioning ? 'opacity-45' : 'opacity-100'
            }`}
          >
            {audioState.trackTitle}
          </span>
        </button>

        {/* Subtle desktop hover volume presets inside the pill */}
        <div className="hidden max-w-0 items-center gap-0.5 overflow-hidden opacity-0 transition-all duration-300 group-focus-within:max-w-[160px] group-focus-within:opacity-100 group-hover:max-w-[160px] group-hover:opacity-100 sm:inline-flex">
          <span className="mx-1 h-3 w-px bg-emerald/20" aria-hidden="true" />
          {AUDIO_LEVEL_PRESETS.map((preset) => {
            const isPresetActive = Math.abs(audioState.masterVolume - preset.volume) < 0.05;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => sensory.setMasterVolume(preset.volume)}
                className={
                  isPresetActive
                    ? 'rounded-full bg-emerald px-1.5 py-0.5 text-[10px] font-medium text-[#FDF7EC]'
                    : 'rounded-full px-1.5 py-0.5 text-[10px] text-ash hover:text-ivory'
                }
              >
                {preset.label}
              </button>
            );
          })}
        </div>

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
