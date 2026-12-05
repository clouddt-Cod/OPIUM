import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, PencilLine, Plus, Repeat, Star } from 'lucide-react';
import { libraryStore, useLibrarySnapshot } from '@/data/libraryStore';
import type { Film, MediaType, Watch } from '@/data/types';
import { resolvePosterImageSrc } from '@/lib/palette';
import { formatRuntimeHours, resolveWatchRuntimeMinutes } from '@/lib/stats';

export interface JournalOverlayProps {
  isReadOnly?: boolean;
  onClose: () => void;
  onSelectFilm: (filmId: string) => void;
  onOpenLog?: () => void;
}

interface MonthBlock {
  key: string;
  label: string;
  totalMinutes: number;
  rows: Array<{ film: Film; watch: Watch }>;
}

function formatMonthLabel(key: string): string {
  const dt = new Date(`${key}-01T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return key;
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function formatWeekdayShort(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
}

export function JournalOverlay({
  isReadOnly = false,
  onClose,
  onSelectFilm,
  onOpenLog,
}: JournalOverlayProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const [selectedDirector, setSelectedDirector] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMedium, setSelectedMedium] = useState<'all' | MediaType>('all');
  const [editingWatchId, setEditingWatchId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const filmById = useMemo(
    () =>
      new Map(
        snapshot.films
          .filter((f) => !f.deletedAt && f.status !== 'watchlist')
          .map((f) => [f.id, f]),
      ),
    [snapshot.films],
  );

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const w of snapshot.watches) {
      if (!w.deletedAt && filmById.has(w.filmId) && w.watchedAt.length >= 4) {
        set.add(w.watchedAt.slice(0, 4));
      }
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [snapshot.watches, filmById]);

  const directors = useMemo(() => {
    const watchedIds = new Set(
      snapshot.watches.filter((w) => !w.deletedAt).map((w) => w.filmId),
    );
    const counts = new Map<string, number>();
    for (const film of filmById.values()) {
      if (watchedIds.has(film.id) && film.director?.trim()) {
        counts.set(film.director, (counts.get(film.director) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filmById, snapshot.watches]);

  const months = useMemo<MonthBlock[]>(() => {
    const groups = new Map<string, MonthBlock>();
    const watches = [...snapshot.watches]
      .filter((w) => !w.deletedAt)
      .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt));

    for (const watch of watches) {
      const film = filmById.get(watch.filmId);
      if (!film) continue;
      if (selectedDirector && film.director !== selectedDirector) continue;
      if (selectedYear !== 'all' && !watch.watchedAt.startsWith(selectedYear)) continue;
      if (selectedMedium !== 'all' && (film.mediaType ?? 'movie') !== selectedMedium) continue;

      const key = watch.watchedAt.slice(0, 7);
      const mins = resolveWatchRuntimeMinutes(film, watch);
      const existing = groups.get(key);
      if (existing) {
        existing.rows.push({ film, watch });
        existing.totalMinutes += mins;
      } else {
        groups.set(key, {
          key,
          label: formatMonthLabel(key),
          totalMinutes: mins,
          rows: [{ film, watch }],
        });
      }
    }
    return [...groups.values()];
  }, [snapshot.watches, filmById, selectedDirector, selectedYear, selectedMedium]);

  const totalVisibleEntries = useMemo(
    () => months.reduce((sum, m) => sum + m.rows.length, 0),
    [months],
  );

  const handleSaveMemory = async (watchId: string) => {
    if (isReadOnly) return;
    await libraryStore.updateWatch(watchId, {
      privateNote: noteDraft.trim() || undefined,
    });
    setEditingWatchId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screening Journal"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-5 py-7 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 text-base text-ash hover:text-ivory"
            >
              <ArrowLeft className="h-4 w-4 text-emerald" strokeWidth={1.75} aria-hidden="true" />
              <span>Back</span>
            </button>
            <div>
              <h2 className="text-4xl tracking-tight text-ivory md:text-5xl">Screening Journal</h2>
              <p className="font-mono mt-1 text-xs text-ash tabular-nums">
                {totalVisibleEntries} {totalVisibleEntries === 1 ? 'entry' : 'entries'} logged
                {selectedDirector ? ` · ${selectedDirector}` : ''}
              </p>
            </div>
          </div>

          {!isReadOnly && onOpenLog ? (
            <button
              type="button"
              onClick={onOpenLog}
              className="atelier-btn font-ui text-sm font-medium"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Log screening</span>
            </button>
          ) : null}
        </div>

        {/* Calm Diary Filter Bar (Year + Medium + Director clear) */}
        <div className="font-ui flex flex-wrap items-center justify-between gap-4 border-b border-emerald/15 pb-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={
                selectedYear === 'all'
                  ? 'rounded-full border border-emerald bg-emerald px-3 py-1 font-medium text-[#FDF7EC]'
                  : 'rounded-full border border-emerald/20 px-3 py-1 text-ash hover:text-ivory'
              }
            >
              All years
            </button>
            {years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={
                  selectedYear === yr
                    ? 'rounded-full border border-emerald bg-emerald px-3 py-1 font-medium text-[#FDF7EC] tabular-nums'
                    : 'rounded-full border border-emerald/20 px-3 py-1 text-ash hover:text-ivory tabular-nums'
                }
              >
                {yr}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Films' },
                { id: 'tv', label: 'Series' },
                { id: 'anime', label: 'Anime' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedMedium(opt.id)}
                className={
                  selectedMedium === opt.id
                    ? 'font-semibold text-emerald underline decoration-emerald underline-offset-4'
                    : 'text-ash hover:text-ivory'
                }
              >
                {opt.label}
              </button>
            ))}
            {selectedDirector ? (
              <button
                type="button"
                onClick={() => setSelectedDirector(null)}
                className="font-medium text-ember underline underline-offset-4"
              >
                Clear {selectedDirector}
              </button>
            ) : null}
          </div>
        </div>

        {/* Chronological Ledger Blocks */}
        <div className="space-y-10">
          {months.length === 0 ? (
            <p className="font-ui py-8 text-sm text-ash">
              No screenings match this view yet. Log a film, series, or anime to record your screening diary.
            </p>
          ) : (
            months.map((month) => (
              <section key={month.key} className="space-y-3">
                <div className="flex items-baseline justify-between gap-4 border-b border-emerald/20 pb-2">
                  <h3 className="text-2xl text-ivory">{month.label}</h3>
                  <span className="font-mono text-xs text-ash tabular-nums">
                    {month.rows.length} {month.rows.length === 1 ? 'entry' : 'entries'} ·{' '}
                    {formatRuntimeHours(month.totalMinutes)}
                  </span>
                </div>

                <div className="divide-y divide-emerald/12">
                  {month.rows.map(({ film, watch }) => {
                    const day = watch.watchedAt.slice(8, 10);
                    const weekday = formatWeekdayShort(watch.watchedAt);
                    const posterSrc = resolvePosterImageSrc(film, 'w185');
                    const isEditing = editingWatchId === watch.id;
                    const metaLine = [
                      film.director,
                      film.year ? String(film.year) : null,
                      film.language,
                      watch.format,
                      watch.seasonLabel,
                      watch.episodeRange,
                      watch.watchedWith ? `with ${watch.watchedWith}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <article key={watch.id} className="py-3.5">
                        <div className="flex items-start justify-between gap-3 sm:gap-5">
                          {/* Left: Date stamp + Mini Cover + Entry Title/Metadata */}
                          <button
                            type="button"
                            onClick={() => onSelectFilm(film.id)}
                            className="group flex min-w-0 flex-1 items-start gap-3 text-left sm:gap-4"
                          >
                            <div className="font-mono w-9 shrink-0 pt-0.5 text-center leading-tight">
                              <span className="block text-lg font-normal text-ivory tabular-nums">
                                {day}
                              </span>
                              <span className="block text-[9px] tracking-[0.14em] text-ash">
                                {weekday}
                              </span>
                            </div>

                            <div className="relative h-14 w-9 shrink-0 overflow-hidden rounded-r-[3px] rounded-l-[1px] bg-emerald shadow-[0_6px_14px_rgba(3,46,35,0.22)] transition-transform duration-300 group-hover:-translate-y-0.5">
                              {posterSrc ? (
                                <img
                                  src={posterSrc}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : null}
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 left-0 w-[4px] bg-gradient-to-r from-[#032E23]/65 via-[#F8E7C9]/20 to-transparent"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="break-words text-xl leading-snug text-ivory transition group-hover:italic group-hover:text-emerald sm:text-2xl">
                                  {film.title}
                                </span>
                                <span
                                  className={`font-mono rounded-[2px] border border-dashed px-1.5 py-0.5 text-[9px] uppercase tracking-[0.14em] ${
                                    watch.format === 'Cinema' || watch.format === 'Festival'
                                      ? 'border-ember/45 bg-ember/8 text-ember'
                                      : 'border-emerald/30 bg-emerald/5 text-emerald'
                                  }`}
                                >
                                  {watch.format}
                                </span>
                                {(film.mediaType ?? 'movie') === 'anime' ? (
                                  <span className="font-mono rounded-full border border-emerald/30 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-emerald">
                                    Anime
                                  </span>
                                ) : film.mediaType === 'tv' ? (
                                  <span className="font-mono rounded-full border border-emerald/30 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-emerald">
                                    Series
                                  </span>
                                ) : null}
                              </div>

                              {metaLine ? (
                                <p className="font-ui mt-0.5 text-xs leading-relaxed text-ash">
                                  {metaLine}
                                </p>
                              ) : null}
                            </div>
                          </button>

                          {/* Right: Rating + Quick Memory Note Trigger */}
                          <div className="font-ui flex shrink-0 items-center gap-2.5 pt-1 text-xs tabular-nums">
                            {watch.rewatch ? (
                              <span title="Rewatch">
                                <Repeat className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                              </span>
                            ) : null}
                            {watch.rating ? (
                              <span className="inline-flex items-center gap-1 font-medium text-tungsten">
                                <Star className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                                {watch.rating.toFixed(1)}
                              </span>
                            ) : null}
                            {!isReadOnly ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingWatchId(null);
                                  } else {
                                    setEditingWatchId(watch.id);
                                    setNoteDraft(watch.privateNote ?? '');
                                  }
                                }}
                                aria-label={`Edit memory note for ${film.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ash transition hover:bg-emerald/10 hover:text-emerald"
                              >
                                <PencilLine className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {/* Inline Private Screening Memory Quote / Quick Editor */}
                        {isEditing ? (
                          <div className="font-ui mt-2.5 ml-20 flex flex-wrap items-center gap-2 border-l-2 border-emerald/35 pl-3 sm:ml-[104px]">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Record a screening memory..."
                              className="min-h-[36px] min-w-[160px] flex-1 border-b border-emerald/25 bg-transparent py-1 text-xs italic text-ivory focus:border-emerald focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveMemory(watch.id)}
                              className="inline-flex min-h-[36px] items-center px-1 text-xs font-semibold text-emerald underline underline-offset-4"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingWatchId(null)}
                              className="inline-flex min-h-[36px] items-center px-1 text-xs text-ash hover:text-ivory"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : !isReadOnly && watch.privateNote ? (
                          <div className="font-ui mt-2 ml-20 flex items-baseline justify-between gap-3 border-l-2 border-emerald/25 pl-3 sm:ml-[104px]">
                            <p className="text-xs italic leading-relaxed text-ivory/85">
                              &ldquo;{watch.privateNote}&rdquo;
                            </p>
                            <button
                              type="button"
                              onClick={() => onSelectFilm(film.id)}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-[11px] text-emerald hover:underline"
                            >
                              <BookOpen className="h-3 w-3" />
                              Inspect
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Director index */}
        {directors.length > 0 ? (
          <section className="space-y-4 border-t border-emerald/15 pt-8">
            <h3 className="text-2xl text-ivory">Directors &amp; Creators</h3>
            <div className="font-ui flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {directors.map(([name, count]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedDirector(selectedDirector === name ? null : name)}
                  className={
                    selectedDirector === name
                      ? 'min-h-[40px] font-semibold text-emerald underline underline-offset-4'
                      : 'min-h-[40px] text-ash hover:text-ivory'
                  }
                >
                  {name} <span className="text-ash/70 tabular-nums">({count})</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
