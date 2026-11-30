import { useState } from 'react';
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
  onSelectOrInspect: () => void;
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
  onSelectOrInspect,
  onToggleDisc,
  onToggleFlip,
  onAfterDelete,
}: MediaHolderProps) {
  const { film, rating, latestWatch, watchCount, catalogNumber } = entry;
  const posterSrc = resolvePosterImageSrc(film, isInspected ? 'w780' : 'w342');
  const [sheenPos, setSheenPos] = useState<{
    x: number;
    y: number;
    tiltX: number;
    tiltY: number;
    active: boolean;
  }>({
    x: 50,
    y: 35,
    tiltX: 0,
    tiltY: 0,
    active: false,
  });
  const [discAngle, setDiscAngle] = useState(32);
  const [noteDraft, setNoteDraft] = useState(latestWatch?.privateNote ?? '');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const tiltY = Number(((relX - 0.5) * 8).toFixed(2));
    const tiltX = Number(((0.5 - relY) * 6).toFixed(2));
    setSheenPos({
      x: Math.round(relX * 100),
      y: Math.round(relY * 100),
      tiltX,
      tiltY,
      active: true,
    });
    setDiscAngle(Math.round(16 + relX * 64 + relY * 18));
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
    ? '60%'
    : isCenter && !flippedBack && isHovered
      ? '14px'
      : '0px';
  const discRotate = discVisibleOut ? '24deg' : isCenter && !flippedBack && isHovered ? '8deg' : '0deg';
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
      onPointerLeave={() =>
        setSheenPos((prev) => ({ ...prev, tiltX: 0, tiltY: 0, active: false }))
      }
    >
      {/* Lively 3D Tiltable Collector Hardcover Movie Book */}
      <div
        className="book-tilt-wrap relative h-[321px] w-[214px] sm:h-[366px] sm:w-[244px] md:h-[414px] md:w-[276px]"
        style={{
          transform:
            !flippedBack && sheenPos.active && (isCenter || isHovered)
              ? `rotateX(${sheenPos.tiltX}deg) rotateY(${sheenPos.tiltY}deg)`
              : 'rotateX(0deg) rotateY(0deg)',
        }}
      >
        {/* Optical Disc (h-[65%] = 269px <= 276px book width): fits book backside cleanly & slides seamlessly */}
        <button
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
            background: `conic-gradient(from ${discAngle}deg, #052e23 0deg, #064e3b 36deg, #27584a 74deg, #e8cfa4 116deg, #07281e 168deg, #064e3b 222deg, #f8e7c9 260deg, #0b3a2d 306deg, #052e23 360deg)`,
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

          <span
            aria-hidden="true"
            className="optical-disc-grooves pointer-events-none absolute inset-0 rounded-full"
          />

          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-full"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(248, 231, 201, 0.32)' }}
          />

          <span className="pointer-events-none relative z-10 flex h-full w-full items-center justify-end rounded-full pr-4 sm:pr-5">
            {discVisibleOut ? (
              <span className="flex w-[36%] flex-col items-end gap-0.5 text-right leading-tight text-[#F8E7C9]">
                <span className="text-[10px] tracking-[0.14em] text-[#EAB65C]">
                  OPIUM · {editionCode}
                </span>
                <span className="w-full truncate text-xs italic">{film.director ?? 'Archival'}</span>
                <span className="text-[11px] opacity-90">
                  {[film.year ? String(film.year) : null, film.runtime ? `${film.runtime}m` : null]
                    .filter(Boolean)
                    .join(', ')}
                </span>
                {latestWatch ? (
                  <span className="text-[10px] tracking-wider text-[#F8E7C9]/85 uppercase">
                    {latestWatch.format}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>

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
          {/* FRONT COVER */}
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
            aria-label={isInspected ? `Turn over ${film.title} book` : `Open ${film.title}`}
            className="holder-face absolute inset-0 block h-full w-full overflow-hidden rounded-r-[6px] rounded-l-[2px] text-left"
            style={{
              opacity: isInspected && flippedBack ? 0 : 1,
              backgroundColor: '#064E3B',
              boxShadow: isInspected
                ? '0 34px 72px rgba(5, 51, 39, 0.42), 0 12px 28px rgba(5, 51, 39, 0.25), 3px 0 0 #EED9B4, 4px 0 0 rgba(6, 78, 59, 0.25)'
                : isCenter || isHovered
                  ? '0 26px 54px rgba(5, 51, 39, 0.32), 0 8px 20px rgba(5, 51, 39, 0.16), 3px 0 0 #EED9B4, 4px 0 0 rgba(6, 78, 59, 0.2)'
                  : '0 16px 34px rgba(5, 51, 39, 0.20), 2px 0 0 rgba(238, 217, 180, 0.7)',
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

            {/* Hardcover linen cloth binding groove + warm cream edge */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-5"
              style={{
                background:
                  'linear-gradient(90deg, rgba(6, 78, 59, 0.55) 0%, rgba(248, 231, 201, 0.28) 18%, rgba(4, 32, 24, 0.52) 48%, rgba(248, 231, 201, 0.08) 76%, transparent 100%)',
              }}
            />

            {/* Embossed gilt foil inner frame rule */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-2.5 rounded-[2px] border transition-opacity duration-300"
              style={{
                borderColor: 'rgba(248, 231, 201, 0.28)',
                opacity: isCenter || isHovered ? 1 : 0,
              }}
            />

            {/* Lively dynamic glossy hardcover sheen */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: sheenPos.active && (isCenter || isHovered) ? 0.36 : 0,
                background: `radial-gradient(circle 190px at ${sheenPos.x}% ${sheenPos.y}%, rgba(248, 231, 201, 0.45), transparent 72%)`,
              }}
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
            className="holder-face holder-face-back absolute inset-0 flex h-full w-full flex-col overflow-hidden rounded-l-[6px] rounded-r-[2px] p-2.5 text-left text-[#F8E7C9]"
            style={{
              opacity: isInspected && flippedBack ? 1 : 0,
              background: 'linear-gradient(165deg, #064e3b 0%, #053327 55%, #032119 100%)',
              boxShadow:
                '0 34px 72px rgba(5, 51, 39, 0.42), -3px 0 0 #EED9B4, -4px 0 0 rgba(6, 78, 59, 0.25)',
            }}
          >
            <div className="flex h-full w-full flex-col justify-between overflow-y-auto rounded-[2px] border border-[#F8E7C9]/28 p-4 sm:p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] tracking-[0.16em] text-[#EAB65C]">
                      OPIUM · {editionCode}
                    </p>
                    <p className="mt-0.5 text-2xl leading-tight text-[#F8E7C9]">{film.title}</p>
                    <p className="text-sm text-[#F8E7C9]/80">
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
                        <Star
                          className={`h-4 w-4 ${filled || half ? 'text-[#EAB65C]' : 'text-[#F8E7C9]/35'}`}
                          strokeWidth={1.5}
                          fill={filled ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                        {half ? (
                          <span className="pointer-events-none absolute inset-y-0 left-1 flex w-1/2 items-center overflow-hidden">
                            <Star
                              className="h-4 w-4 shrink-0 text-[#EAB65C]"
                              strokeWidth={1.5}
                              fill="currentColor"
                              aria-hidden="true"
                            />
                          </span>
                        ) : null}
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

                <p className="text-xs leading-relaxed text-[#F8E7C9]/80">{formatWatchedLine(entry)}</p>

                {!isReadOnly ? (
                  <div className="space-y-2">
                    {isEditingNote ? (
                      <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                        <textarea
                          rows={2}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Write a personal note from watching this..."
                          className="w-full resize-none bg-transparent text-sm italic text-[#F8E7C9] placeholder:text-[#F8E7C9]/50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSavePrivateNote()}
                          className="text-xs text-[#EAB65C] underline underline-offset-4"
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
                        className="block text-left text-xs italic text-[#F8E7C9]/85 hover:text-[#EAB65C]"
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
                        className="hover:text-[#F8E7C9]"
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
                          className="text-[#F8E7C9] underline underline-offset-4"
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
                          className="hover:text-[#F8E7C9]"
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
          className="poster-reflection mt-1 hidden h-14 w-[244px] overflow-hidden opacity-35 md:block md:w-[276px]"
        >
          <img
            src={posterSrc}
            alt=""
            width={276}
            height={414}
            draggable={false}
            className="h-[414px] w-full object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
