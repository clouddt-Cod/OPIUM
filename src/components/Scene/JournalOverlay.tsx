import { useMemo, useState } from 'react';
import { ArrowLeft, Repeat, Star } from 'lucide-react';
import { useLibrarySnapshot } from '@/data/libraryStore';
import type { Film, Watch } from '@/data/types';

export interface JournalOverlayProps {
  onClose: () => void;
  onSelectFilm: (filmId: string) => void;
}

interface MonthBlock {
  key: string;
  label: string;
  rows: Array<{ film: Film; watch: Watch }>;
}

function formatMonthLabel(key: string): string {
  const dt = new Date(`${key}-01T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return key;
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function JournalOverlay({ onClose, onSelectFilm }: JournalOverlayProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const [selectedDirector, setSelectedDirector] = useState<string | null>(null);

  const filmById = useMemo(
    () => new Map(snapshot.films.filter((f) => !f.deletedAt).map((f) => [f.id, f])),
    [snapshot.films],
  );

  const directors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const film of filmById.values()) {
      if (film.director?.trim()) {
        counts.set(film.director, (counts.get(film.director) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filmById]);

  const months = useMemo<MonthBlock[]>(() => {
    const groups = new Map<string, MonthBlock>();
    const watches = [...snapshot.watches]
      .filter((w) => !w.deletedAt)
      .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt));

    for (const watch of watches) {
      const film = filmById.get(watch.filmId);
      if (!film) continue;
      if (selectedDirector && film.director !== selectedDirector) continue;
      const key = watch.watchedAt.slice(0, 7);
      const existing = groups.get(key);
      if (existing) {
        existing.rows.push({ film, watch });
      } else {
        groups.set(key, { key, label: formatMonthLabel(key), rows: [{ film, watch }] });
      }
    }
    return [...groups.values()];
  }, [snapshot.watches, filmById, selectedDirector]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screening Journal"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-6 py-8 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-4xl space-y-10">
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
              {selectedDirector ? (
                <button
                  type="button"
                  onClick={() => setSelectedDirector(null)}
                  className="font-ui mt-2 text-sm text-emerald underline underline-offset-4"
                >
                  Filtered by {selectedDirector} (clear)
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Chronological editorial rows */}
        <div className="space-y-10">
          {months.length === 0 ? (
            <p className="font-ui py-8 text-sm text-ash">
              No screenings logged yet. Add watched films to build your monthly screening diary.
            </p>
          ) : (
            months.map((month) => (
              <section key={month.key} className="space-y-4">
                <h3 className="text-2xl text-ash">{month.label}</h3>
                <div className="divide-y divide-emerald/15">
                  {month.rows.map(({ film, watch }) => {
                    const day = watch.watchedAt.slice(8, 10);
                    const subtitle = [
                      film.director,
                      film.year ? String(film.year) : null,
                      film.language,
                      watch.format,
                    ]
                      .filter(Boolean)
                      .join(', ');
                    return (
                      <button
                        key={watch.id}
                        type="button"
                        onClick={() => onSelectFilm(film.id)}
                        className="flex min-h-[54px] w-full items-baseline justify-between gap-4 py-3 text-left hover:text-emerald"
                      >
                        <div className="flex min-w-0 items-baseline gap-4">
                          <span className="w-7 shrink-0 text-xl text-ash tabular-nums">{day}</span>
                          <div className="min-w-0">
                            <span className="block break-words text-xl leading-snug text-ivory sm:inline sm:text-2xl">
                              {film.title}
                            </span>
                            {subtitle ? (
                              <span className="font-ui mt-0.5 block text-xs text-ash sm:mt-0 sm:ml-3 sm:inline">
                                {subtitle}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="font-ui flex shrink-0 items-center gap-3 text-xs tabular-nums">
                          {watch.rewatch ? (
                            <Repeat className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
                          ) : null}
                          {watch.rating ? (
                            <span className="inline-flex items-center gap-1 text-tungsten">
                              <Star className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                              {watch.rating.toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Director index */}
        <section className="space-y-4 border-t border-emerald/15 pt-8">
          <h3 className="text-2xl text-ivory">Directors</h3>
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
      </div>
    </div>
  );
}
