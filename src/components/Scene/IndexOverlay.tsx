import { useMemo, useState } from 'react';
import { ArrowLeft, Dices, Heart, Repeat, Search, Star } from 'lucide-react';
import { useLibrarySnapshot } from '@/data/libraryStore';
import type { FilterState } from '@/data/types';
import {
  buildShelfFilms,
  filterAndSortShelfFilms,
  getAvailableDecades,
  getAvailableGenres,
  getDefaultFilterState,
} from '@/lib/filters';
import { resolvePosterImageSrc } from '@/lib/palette';

export interface IndexOverlayProps {
  onClose: () => void;
  onSelectFilm: (filmId: string) => void;
}

export function IndexOverlay({ onClose, onSelectFilm }: IndexOverlayProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const [filters, setFilters] = useState<FilterState>(() => getDefaultFilterState());

  const allEntries = useMemo(
    () => buildShelfFilms(snapshot.films, snapshot.watches),
    [snapshot.films, snapshot.watches],
  );

  const visibleEntries = useMemo(
    () => filterAndSortShelfFilms(allEntries, filters),
    [allEntries, filters],
  );

  const decades = useMemo(() => getAvailableDecades(allEntries), [allEntries]);
  const genres = useMemo(() => getAvailableGenres(allEntries), [allEntries]);

  const handlePickTonight = () => {
    const pool =
      visibleEntries.filter((item) => item.film.status === 'watchlist').length > 0
        ? visibleEntries.filter((item) => item.film.status === 'watchlist')
        : visibleEntries;
    if (pool.length === 0) return;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    onSelectFilm(chosen.film.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Film Index"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-6 py-8 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-6xl space-y-8">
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
              <h2 className="text-4xl tracking-tight text-ivory md:text-5xl">Film Index</h2>
              <p className="font-ui mt-1 text-sm text-ash tabular-nums">
                {visibleEntries.length} of {allEntries.length} titles
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={visibleEntries.length === 0}
            onClick={handlePickTonight}
            className="atelier-btn font-ui text-sm font-medium"
          >
            <Dices className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Pick tonight&apos;s film</span>
          </button>
        </div>

        {/* Minimal typographic filter strip on warm cream */}
        <div className="font-ui flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-emerald/15 pb-4 text-sm">
          <label className="relative flex min-w-[220px] flex-1 items-center gap-2 text-ash">
            <Search className="h-4 w-4 shrink-0 text-emerald" strokeWidth={1.6} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search title, director, or companion..."
              className="w-full bg-transparent py-2 text-ivory placeholder:text-ash/70 focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-4">
            {(['all', 'watched', 'watchlist'] as const).map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setFilters({ ...filters, collection: col })}
                className={
                  filters.collection === col
                    ? 'min-h-[44px] font-semibold text-emerald underline decoration-emerald underline-offset-8'
                    : 'min-h-[44px] text-ash hover:text-ivory'
                }
              >
                {col === 'all' ? 'All' : col === 'watched' ? 'Watched' : 'Watchlist'}
              </button>
            ))}

            <select
              aria-label="Decade"
              value={filters.decade}
              onChange={(e) => setFilters({ ...filters, decade: e.target.value })}
              className="min-h-[44px] bg-transparent text-ash focus:text-ivory focus:outline-none"
            >
              <option value="all" className="bg-cream text-ivory">
                All decades
              </option>
              {decades.map((d) => (
                <option key={d} value={d} className="bg-cream text-ivory">
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Genre"
              value={filters.genre}
              onChange={(e) => setFilters({ ...filters, genre: e.target.value })}
              className="min-h-[44px] bg-transparent text-ash focus:text-ivory focus:outline-none"
            >
              <option value="all" className="bg-cream text-ivory">
                All genres
              </option>
              {genres.map((g) => (
                <option key={g} value={g} className="bg-cream text-ivory">
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Contact sheet of bare 2:3 glowing film posters */}
        {visibleEntries.length === 0 ? (
          <p className="py-12 text-xl text-ash">No films match this filter.</p>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleEntries.map((entry) => {
              const { film, rating, watchCount } = entry;
              const posterSrc = resolvePosterImageSrc(film, 'w342');
              return (
                <button
                  key={film.id}
                  type="button"
                  onClick={() => onSelectFilm(film.id)}
                  className="group flex flex-col text-left focus-visible:outline-2"
                >
                  <div
                    className="relative w-full overflow-hidden rounded-[3px] bg-floor transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1.5"
                    style={{ aspectRatio: '2 / 3' }}
                  >
                    {posterSrc ? (
                      <img
                        src={posterSrc}
                        alt={`${film.title} poster`}
                        width={272}
                        height={408}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <span className="truncate text-lg leading-tight text-ivory group-hover:text-tungsten">
                      {film.title}
                    </span>
                    <span className="font-ui flex shrink-0 items-center gap-1.5 text-xs text-ash tabular-nums">
                      {film.favorite ? (
                        <Heart className="h-3 w-3 text-ember" fill="currentColor" aria-hidden="true" />
                      ) : null}
                      {watchCount > 1 ? (
                        <Repeat className="h-3 w-3 text-ember" aria-hidden="true" />
                      ) : null}
                      {rating ? (
                        <span className="inline-flex items-center gap-0.5 text-tungsten">
                          <Star className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                          {rating.toFixed(1)}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <p className="font-ui truncate text-xs text-ash">
                    {[film.director, film.year ? String(film.year) : null].filter(Boolean).join(', ')}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
