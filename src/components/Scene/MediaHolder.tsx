import { useEffect, useId, useRef, useState } from 'react';
import { Heart, Repeat, Star } from 'lucide-react';
import { libraryStore } from '@/data/libraryStore';
import type { ShelfFilm } from '@/data/types';
import { resolvePosterImageSrc } from '@/lib/palette';
import { sensory } from '@/lib/sensory';

export interface MediaHolderProps {
  entry: ShelfFilm;
  isCenter: boolean;
  isHovered: boolean;
  isInspected: boolean;
  discSlidOut: boolean;
  flippedBack: boolean;
  isReadOnly: boolean;
  audioPlaying?: boolean;
  isTonightPick?: boolean;
  onSelectOrInspect: () => void;
  onDoubleFlip?: () => void;
  onToggleDisc: () => void;
  onToggleFlip: () => void;
  onAfterDelete?: () => void;
}

function formatWatchedLine(entry: ShelfFilm): string {
  const latest = entry.latestWatch;
  if (!latest) {
    return 'Queued on your watchlist';
  }
  const dt = new Date(latest.watchedAt);
  const datePart = Number.isNaN(dt.getTime())
    ? latest.watchedAt.slice(0, 10)
    : dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const parts = [`Watched ${datePart}`, latest.format];
  if (latest.seasonLabel) {
    parts.push(latest.seasonLabel);
  }
  if (latest.episodeRange) {
    parts.push(latest.episodeRange);
  }
  if (latest.watchedWith) {
    parts.push(`with ${latest.watchedWith}`);
  }
  if (entry.watchCount > 1) {
    parts.push(`${entry.watchCount} screenings`);
  }
  return parts.join(', ');
}

export function MediaHolder({
  entry,
  isCenter,
  isHovered,
  isInspected,
  discSlidOut,
  flippedBack,
  isReadOnly,
  audioPlaying = false,
  isTonightPick = false,
  onSelectOrInspect,
  onDoubleFlip,
  onToggleDisc,
  onToggleFlip,
  onAfterDelete,
}: MediaHolderProps) {
  const { film, rating, latestWatch, watchCount, catalogNumber } = entry;
  const uid = useId().replace(/:/g, '');
  const outerDiscArcId = `disc-outer-${uid}`;
  const innerDiscArcId = `disc-inner-${uid}`;
  const posterSrc = resolvePosterImageSrc(film, isInspected ? 'w780' : 'w342');
  const tiltWrapRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLSpanElement | null>(null);
  const discBtnRef = useRef<HTMLButtonElement | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const [noteDraft, setNoteDraft] = useState(latestWatch?.privateNote ?? '');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    return () => {
      if (pointerRafRef.current !== null) {
        cancelAnimationFrame(pointerRafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const tiltY = Number(((relX - 0.5) * 8).toFixed(2));
    const tiltX = Number(((0.5 - relY) * 6).toFixed(2));
    const pctX = Math.round(relX * 100);
    const pctY = Math.round(relY * 100);
    const nextAngle = Math.round(16 + relX * 64 + relY * 18);

    if (pointerRafRef.current !== null) {
      cancelAnimationFrame(pointerRafRef.current);
    }
    pointerRafRef.current = requestAnimationFrame(() => {
      if (tiltWrapRef.current && !flippedBack && (isCenter || isHovered)) {
        tiltWrapRef.current.style.transitionDuration = '60ms';
        tiltWrapRef.current.style.transform = `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      }
      if (sheenRef.current && (isCenter || isHovered)) {
        sheenRef.current.style.opacity = '0.38';
        sheenRef.current.style.background = `radial-gradient(circle 210px at ${pctX}% ${pctY}%, rgba(248, 231, 201, 0.45), transparent 72%)`;
      }
      if (discBtnRef.current) {
        discBtnRef.current.style.setProperty('--disc-glint-angle', `${nextAngle}deg`);
      }
      pointerRafRef.current = null;
    });
  };

  const resetPointerTilt = () => {
    if (pointerRafRef.current !== null) {
      cancelAnimationFrame(pointerRafRef.current);
      pointerRafRef.current = null;
    }
    if (tiltWrapRef.current) {
      tiltWrapRef.current.style.transitionDuration = '480ms';
      tiltWrapRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const handleSetRating = async (starValue: number) => {
    if (isReadOnly) return;
    sensory.hapticStep();
    const current = rating ?? 0;
    const nextRating =
      current === starValue ? starValue - 0.5 : current === starValue - 0.5 ? 0 : starValue;
    if (latestWatch) {
      await libraryStore.updateWatch(latestWatch.id, {
        rating: nextRating > 0 ? nextRating : undefined,
      });
    } else {
      await libraryStore.addWatch({
        filmId: film.id,
        watchedAt: new Date().toISOString(),
        rating: nextRating > 0 ? nextRating : undefined,
        format: 'Streaming',
      });
    }
  };

  const handleSavePrivateNote = async () => {
    if (isReadOnly) return;
    if (latestWatch) {
      await libraryStore.updateWatch(latestWatch.id, {
        privateNote: noteDraft.trim() || undefined,
      });
    }
    setIsEditingNote(false);
  };

  // Symmetrical diptych balance: disc w-[94%] (260px) fits cleanly inside 276px book at rest;
  // when opened, book glides left (-76px) while disc glides right (60%) so both sit dead-centered together.
  const discVisibleOut = isInspected && discSlidOut && !flippedBack;
  const discTranslateX = discVisibleOut
    ? '64%'
    : isCenter && !flippedBack && isHovered
      ? '14px'
      : '0px';
  const discRotate = discVisibleOut ? '0deg' : isCenter && !flippedBack && isHovered ? '8deg' : '0deg';
  const discOpacity = flippedBack ? 0 : discVisibleOut ? 1 : isCenter && isHovered ? 0.96 : 0;

  const opticalCenterShift = discVisibleOut ? '-76px' : '0px';
  const editionCode = `NO. ${String(catalogNumber).padStart(3, '0')}`;

  return (
    <div
      className={`relative flex flex-col items-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        discVisibleOut ? 'book-mobile-shift' : ''
      }`}
      style={{
        transform: `translateX(${opticalCenterShift}) translateY(${!isInspected && isHovered ? '-12px' : '0px'})`,
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointerTilt}
    >
      {/* Multi-Pass Emerald Contact AO + Wide Atmospheric Floor Penumbra */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-5 left-1/2 -z-10 h-7 w-[90%] -translate-x-1/2 rounded-full blur-xl transition-all duration-500"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(6, 78, 59, 0.20) 0%, rgba(6, 78, 59, 0.06) 54%, transparent 80%)',
          transform: !isInspected && isHovered ? 'translateX(-50%) scale(1.06)' : 'translateX(-50%) scale(1)',
          opacity: isCenter || isInspected ? 0.92 : 0.44,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-3 left-1/2 -z-10 h-4 w-[76%] -translate-x-1/2 rounded-full blur-md transition-all duration-500"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(3, 46, 35, 0.42) 0%, rgba(3, 46, 35, 0.14) 48%, transparent 78%)',
          transform: !isInspected && isHovered ? 'translateX(-50%) scale(0.90)' : 'translateX(-50%) scale(1)',
          opacity: isCenter || isInspected ? 0.94 : 0.48,
        }}
      />

      {/* Lively 3D Tiltable Collector Hardcover Movie Book */}
      <div
        ref={tiltWrapRef}
        className={`book-tilt-wrap relative h-[276px] w-[184px] sm:h-[360px] sm:w-[240px] md:h-[408px] md:w-[272px] ${
          isTonightPick ? 'roulette-picked-pulse rounded-[6px]' : ''
        }`}
      >
        {/* Woven Satin Bookmark Ribbons anchored inside top page edge (Favorite = Gold, Rewatch = Ember, Watchlist/Series = Emerald) */}
        {!flippedBack && (film.favorite || watchCount > 1 || film.status === 'watchlist' || (film.mediaType ?? 'movie') !== 'movie') ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[7px] right-4 z-20 flex items-start gap-1"
          >
            {film.favorite ? (
              <span
                className="satin-ribbon-tip block h-[22px] w-[11px] shadow-[0_3px_6px_rgba(4,24,18,0.34)]"
                style={{
                  background:
                    'linear-gradient(135deg, #f3cd7a 0%, #eab65c 45%, #b87c1e 100%)',
                }}
              />
            ) : null}
            {watchCount > 1 ? (
              <span
                className="satin-ribbon-tip block h-[19px] w-[9px] shadow-[0_3px_6px_rgba(4,24,18,0.32)]"
                style={{
                  background:
                    'linear-gradient(135deg, #d86449 0%, #b8442a 55%, #842b17 100%)',
                }}
              />
            ) : null}
            {!film.favorite && watchCount <= 1 && (film.status === 'watchlist' || (film.mediaType ?? 'movie') !== 'movie') ? (
              <span
                className="satin-ribbon-tip block h-[18px] w-[10px] shadow-[0_3px_6px_rgba(4,24,18,0.32)]"
                style={{
                  background:
                    'linear-gradient(135deg, #1b7f62 0%, #064e3b 55%, #032c21 100%)',
                }}
              />
            ) : null}
          </div>
        ) : null}
        {/* Optical Disc (h-[65%] = 269px <= 276px book width): fits book backside cleanly & slides seamlessly */}
        <button
          ref={discBtnRef}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            if (isInspected) {
              onToggleDisc();
            } else {
              onSelectOrInspect();
            }
          }}
          aria-label={isInspected ? `Slide disc for ${film.title}` : `Inspect ${film.title}`}
          className="optical-disc absolute top-1/2 right-2 flex aspect-square w-[94%] -translate-y-1/2 items-center justify-end overflow-hidden rounded-full focus-visible:outline-2"
          style={{
            transform: `translateX(${discTranslateX}) rotate(${discRotate})`,
            background:
              'conic-gradient(from var(--disc-glint-angle, 32deg), #052e23 0deg, #064e3b 36deg, #27584a 74deg, #e8cfa4 116deg, #07281e 168deg, #064e3b 222deg, #f8e7c9 260deg, #0b3a2d 306deg, #052e23 360deg)',
            boxShadow: discVisibleOut
              ? '0 28px 56px rgba(5, 51, 39, 0.34), inset 0 0 0 1.5px rgba(248, 231, 201, 0.48)'
              : '0 14px 28px rgba(5, 51, 39, 0.22), inset 0 0 0 1px rgba(248, 231, 201, 0.28)',
            opacity: discOpacity,
            pointerEvents: discOpacity === 0 ? 'none' : 'auto',
          }}
        >
          {posterSrc ? (
            <img
              src={posterSrc}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 rounded-full object-cover opacity-22 mix-blend-screen blur-[2px]"
            />
          ) : null}

          {/* 4-Layer Optical Disc Diffraction + Grooves + Glossy Specular Reflection */}
          <span
            aria-hidden="true"
            className="disc-diffraction pointer-events-none absolute inset-0 rounded-full opacity-75"
          />
          <span
            aria-hidden="true"
            className={`optical-disc-grooves pointer-events-none absolute inset-0 rounded-full ${
              discVisibleOut && audioPlaying ? 'optical-disc-grooves-spin' : ''
            }`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full mix-blend-overlay"
            style={{
              background:
                'linear-gradient(128deg, transparent 30%, rgba(255, 252, 244, 0.55) 48%, rgba(255, 252, 244, 0.12) 53%, transparent 68%)',
            }}
          />

          {/* Subtle right-crescent printed emerald glaze for crisp silkscreen disc typography */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 76% 50%, rgba(4, 34, 25, 0.54) 0%, rgba(4, 34, 25, 0.24) 48%, transparent 72%)',
            }}
          />

          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-full"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(248, 231, 201, 0.32)' }}
          />

          {discVisibleOut ? (
            <svg
              viewBox="0 0 240 240"
              aria-hidden="true"
              className="pointer-events-none relative z-10 h-full w-full"
            >
              <defs>
                <path id={outerDiscArcId} d="M 152.8 29.8 A 96 96 0 0 1 152.8 210.2" />
                <path id={innerDiscArcId} d="M 155.3 52.8 A 76 76 0 0 1 155.3 187.2" />
              </defs>
              <text
                fill="#F8E7C9"
                fillOpacity="0.96"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '7.8px',
                  letterSpacing: '0.14em',
                  textShadow: '0 1px 2px rgba(3, 33, 25, 0.88)',
                }}
              >
                <textPath href={`#${outerDiscArcId}`} startOffset="50%" textAnchor="middle">
                  {[
                    editionCode,
                    film.year ? String(film.year) : null,
                    (film.mediaType ?? 'movie') !== 'movie' && film.episodeCount
                      ? `${film.episodeCount} EP`
                      : film.runtime
                        ? `${film.runtime}M`
                        : null,
                    latestWatch?.format ? latestWatch.format.toUpperCase() : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </textPath>
              </text>
              <text
                fill="#F4D38B"
                fillOpacity="0.96"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontStyle: 'italic',
                  fontSize: '12px',
                  letterSpacing: '0.03em',
                  textShadow: '0 1px 3px rgba(3, 33, 25, 0.9)',
                }}
              >
                <textPath href={`#${innerDiscArcId}`} startOffset="50%" textAnchor="middle">
                  {(film.director ?? 'OPIUM Archival').slice(0, 26)}
                </textPath>
              </text>
            </svg>
          ) : null}

          {/* Compact Emerald Center Hub + Spindle */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background:
                'radial-gradient(circle, transparent 40%, rgba(6, 78, 59, 0.94) 42%, rgba(248, 231, 201, 0.3) 65%, transparent 68%)',
              boxShadow: 'inset 0 0 0 1px rgba(248, 231, 201, 0.42)',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-[15%] w-[15%] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              backgroundColor: '#F8E7C9',
              boxShadow: 'inset 0 0 0 2px #064E3B',
            }}
          />
        </button>

        {/* Physical Hardcover Movie Book */}
        <div
          className="holder-case-3d relative z-10 h-full w-full"
          data-flipped={isInspected && flippedBack ? 'true' : 'false'}
        >
          {/* True 3D Paper Fore-Edge & Cloth Spine Thickness (visible mid-flip and at rest) */}
          <span
            aria-hidden="true"
            className="holder-edge-right pointer-events-none absolute top-[3px] bottom-[3px] right-0 w-[6px] origin-right"
            style={{
              background:
                'repeating-linear-gradient(180deg, #F6E6CA 0px, #F6E6CA 1px, #E4CEAA 1px, #E4CEAA 2px)',
              boxShadow: 'inset 1px 0 2px rgba(5, 51, 39, 0.22)',
            }}
          />
          <span
            aria-hidden="true"
            className="holder-edge-left pointer-events-none absolute top-[1px] bottom-[1px] left-0 w-[6px] origin-left"
            style={{
              background: 'linear-gradient(180deg, #064E3B 0%, #043225 50%, #032119 100%)',
              boxShadow: 'inset 0 0 2px rgba(234, 182, 92, 0.28)',
            }}
          />

          {/* Subtle Recessed Cream Paper Page-Block Fore-Edge */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[3px] -right-[3px] w-[3px] rounded-r-[2px]"
            style={{
              background:
                'repeating-linear-gradient(180deg, #F6E6CA 0px, #F6E6CA 1px, #E2CBA5 1px, #E2CBA5 2px)',
              boxShadow: 'inset 1px 0 1.5px rgba(5, 51, 39, 0.22), 1px 0 0 rgba(6, 78, 59, 0.14)',
              opacity: isInspected && flippedBack ? 0 : 1,
            }}
          />

          {/* Borderless Full-Poster Collector Hardcover Front */}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              if (isInspected) {
                onToggleFlip();
              } else {
                onSelectOrInspect();
              }
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onDoubleFlip?.();
            }}
            aria-label={isInspected ? `Turn over ${film.title} book` : `Open ${film.title}`}
            className="holder-face holder-face-front absolute inset-0 block h-full w-full overflow-hidden rounded-r-[6px] rounded-l-[2px] text-left"
            style={{
              pointerEvents: isInspected && flippedBack ? 'none' : 'auto',
              backgroundColor: '#064E3B',
              boxShadow: isInspected
                ? '0 34px 72px rgba(3, 46, 35, 0.44), 0 12px 28px rgba(3, 46, 35, 0.25), inset 0 1px 0 rgba(255, 250, 240, 0.30)'
                : isCenter || isHovered
                  ? '0 26px 54px rgba(3, 46, 35, 0.32), 0 8px 20px rgba(3, 46, 35, 0.16), inset 0 1px 0 rgba(255, 250, 240, 0.22)'
                  : '0 16px 34px rgba(3, 46, 35, 0.20)',
            }}
          >
            {posterSrc ? (
              <img
                src={posterSrc}
                alt={`${film.title} poster`}
                width={342}
                height={513}
                loading={isCenter ? 'eager' : 'lazy'}
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col justify-between bg-[#064E3B] p-6 text-[#F8E7C9]">
                <span className="text-sm opacity-75">{film.year ?? ''}</span>
                <span className="text-2xl leading-tight">{film.title}</span>
                <span className="text-sm opacity-75">{film.director ?? ''}</span>
              </div>
            )}

            {/* Hardcover linen cloth binding groove overlay (zero border around artwork) */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-5"
              style={{
                background:
                  'linear-gradient(90deg, rgba(4, 32, 24, 0.42) 0%, rgba(248, 231, 201, 0.20) 22%, rgba(4, 32, 24, 0.38) 46%, rgba(248, 231, 201, 0.06) 68%, transparent 100%)',
              }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-3 left-[10px] w-px bg-[#F8E7C9]/20"
            />

            {/* Subtle top-right edition tag when inspecting or for Series / Anime */}
            {(isInspected || (film.mediaType ?? 'movie') !== 'movie') && (isCenter || isHovered || isInspected) ? (
              <span
                aria-hidden="true"
                className="font-mono pointer-events-none absolute top-3 right-3 rounded-[2px] border border-[#F8E7C9]/35 bg-[#053327]/80 px-1.5 py-0.5 text-[9px] tracking-[0.14em] text-[#F8E7C9] uppercase backdrop-blur-xs"
              >
                {(film.mediaType ?? 'movie') === 'anime'
                  ? `Anime${film.seasonNumber ? ` · S${film.seasonNumber}` : ''}`
                  : film.mediaType === 'tv'
                    ? `Series${film.seasonNumber ? ` · S${film.seasonNumber}` : ''}`
                    : editionCode}
              </span>
            ) : null}

            {/* Lively dynamic glossy hardcover sheen */}
            <span
              ref={sheenRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
            />

            {/* Whisper neighbor title caption when hovering side books */}
            {!isCenter && isHovered ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#04241b]/95 via-[#064E3B]/65 to-transparent p-3.5 text-base leading-tight text-[#F8E7C9]"
              >
                {film.title}
              </span>
            ) : null}
          </button>

          {/* BACK COVER (#064E3B Emerald Hardcover Jacket + Compact Recessed Disc Pocket) */}
          <div
            aria-hidden={!(isInspected && flippedBack)}
            className="holder-face holder-face-back absolute inset-0 flex h-full w-full flex-col overflow-hidden rounded-l-[6px] rounded-r-[2px] p-2 text-left text-[#F8E7C9] sm:p-2.5"
            style={{
              pointerEvents: isInspected && flippedBack ? 'auto' : 'none',
              background: 'linear-gradient(165deg, #064e3b 0%, #053327 55%, #032119 100%)',
              boxShadow:
                '0 34px 72px rgba(5, 51, 39, 0.42), -3px 0 0 #EED9B4, -4px 0 0 rgba(6, 78, 59, 0.25)',
            }}
          >
            <div className="flex h-full w-full flex-col justify-between overflow-y-auto rounded-[2px] border border-[#F8E7C9]/28 p-3 sm:p-5">
              <div className="space-y-2.5 sm:space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] tracking-[0.14em] text-[#EAB65C] sm:text-[11px] sm:tracking-[0.16em]">
                      OPIUM · {editionCode}
                      {(film.mediaType ?? 'movie') === 'anime'
                        ? film.seasonNumber
                          ? ` · ANIME · S${film.seasonNumber}`
                          : ' · ANIME'
                        : film.mediaType === 'tv'
                          ? film.seasonNumber
                            ? ` · SERIES · S${film.seasonNumber}`
                            : ' · SERIES'
                          : ''}
                    </p>
                    <p className="mt-0.5 text-lg leading-tight text-[#F8E7C9] sm:text-2xl">{film.title}</p>
                    <p className="font-ui text-xs text-[#F8E7C9]/80 sm:text-sm">
                      {[film.director, film.year ? String(film.year) : null].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  {!isReadOnly ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void libraryStore.updateFilm(film.id, { favorite: !film.favorite });
                      }}
                      aria-label={film.favorite ? 'Remove favorite' : 'Mark favorite'}
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center"
                    >
                      <Heart
                        className={`h-4 w-4 ${film.favorite ? 'text-[#EAB65C]' : 'text-[#F8E7C9]/65 hover:text-[#F8E7C9]'}`}
                        strokeWidth={1.6}
                        fill={film.favorite ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  ) : film.favorite ? (
                    <Heart
                      className="h-4 w-4 shrink-0 text-[#EAB65C]"
                      strokeWidth={1.6}
                      fill="currentColor"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>

                {film.tagline ? (
                  <p className="text-sm italic leading-snug text-[#EAB65C]">{film.tagline}</p>
                ) : null}

                {film.synopsis ? (
                  <p className="line-clamp-3 text-sm leading-relaxed text-[#F8E7C9]/85">
                    {film.synopsis}
                  </p>
                ) : null}
              </div>

              <div className="space-y-3 border-t border-[#F8E7C9]/20 pt-3.5">
                <div className="flex items-center gap-1" role="group" aria-label="Film rating">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const current = rating ?? 0;
                    const filled = current >= star;
                    const half = !filled && current >= star - 0.5;
                    return (
                      <button
                        key={star}
                        type="button"
                        disabled={isReadOnly}
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleSetRating(star);
                        }}
                        aria-label={`Rate ${star} of 5`}
                        className="relative inline-flex min-h-[36px] min-w-[28px] items-center justify-center disabled:cursor-default"
                      >
                        <span className="relative h-4 w-4">
                          <Star
                            className={`h-4 w-4 ${filled || half ? 'text-[#EAB65C]' : 'text-[#F8E7C9]/35'}`}
                            strokeWidth={1.5}
                            fill={filled ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                          {half ? (
                            <span className="pointer-events-none absolute inset-y-0 left-0 flex w-1/2 items-center overflow-hidden">
                              <Star
                                className="h-4 w-4 shrink-0 text-[#EAB65C]"
                                strokeWidth={1.5}
                                fill="currentColor"
                                aria-hidden="true"
                              />
                            </span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                  {rating ? (
                    <span className="ml-1 text-sm text-[#F8E7C9]">{rating.toFixed(1)}</span>
                  ) : null}
                  {watchCount > 1 ? (
                    <span className="ml-auto inline-flex items-center gap-1 text-xs text-[#EAB65C]">
                      <Repeat className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                      {watchCount}x
                    </span>
                  ) : null}
                </div>

                <p className="font-ui text-xs leading-relaxed text-[#F8E7C9]/80">{formatWatchedLine(entry)}</p>

                {!isReadOnly ? (
                  <div className="font-ui space-y-2">
                    {isEditingNote ? (
                      <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                        <textarea
                          rows={2}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Write a personal note from watching this..."
                          className="w-full resize-none bg-transparent text-xs italic text-[#F8E7C9] placeholder:text-[#F8E7C9]/50 focus:outline-none sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSavePrivateNote()}
                          className="inline-flex min-h-[36px] items-center text-xs text-[#EAB65C] underline underline-offset-4"
                        >
                          Keep note
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNoteDraft(latestWatch?.privateNote ?? '');
                          setIsEditingNote(true);
                        }}
                        className="block min-h-[36px] text-left text-xs italic text-[#F8E7C9]/85 hover:text-[#EAB65C]"
                      >
                        {latestWatch?.privateNote
                          ? `“${latestWatch.privateNote}”`
                          : 'Add a quiet private note'}
                      </button>
                    )}

                    <div className="flex items-center justify-between pt-1 text-xs text-[#F8E7C9]/75">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void libraryStore.updateFilm(film.id, {
                            status: film.status === 'watchlist' ? 'watched' : 'watchlist',
                          });
                        }}
                        className="inline-flex min-h-[36px] items-center hover:text-[#F8E7C9]"
                      >
                        {film.status === 'watchlist' ? 'Move to watched' : 'Move to watchlist'}
                      </button>

                      {confirmRemove ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void libraryStore.deleteFilm(film.id).then(() => onAfterDelete?.());
                          }}
                          className="inline-flex min-h-[36px] items-center text-[#F8E7C9] underline underline-offset-4"
                        >
                          Confirm remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmRemove(true);
                          }}
                          className="inline-flex min-h-[36px] items-center hover:text-[#F8E7C9]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle flush gallery reflection */}
      {isCenter && posterSrc && !flippedBack ? (
        <div
          aria-hidden="true"
          className="poster-reflection mt-1 hidden h-14 w-[240px] overflow-hidden opacity-35 sm:block md:w-[272px]"
        >
          <img
            src={posterSrc}
            alt=""
            width={272}
            height={408}
            draggable={false}
            className="h-[408px] w-full object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
