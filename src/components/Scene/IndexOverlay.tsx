import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  Dices,
  Heart,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { useLibrarySnapshot } from '@/data/libraryStore';
import type { FilterState, SortField } from '@/data/types';
import {
  buildShelfFilms,
  filterAndSortShelfFilms,
  getAvailableActors,
  getAvailableDecades,
  getAvailableFranchises,
  getAvailableGenres,
  getAvailableLanguages,
  getDefaultFilterState,
  hasActiveAttributeFilter,
} from '@/lib/filters';
import { resolvePosterImageSrc } from '@/lib/palette';
import { AUDIO_LEVEL_PRESETS, sensory, type GalleryAudioSnapshot } from '@/lib/sensory';

export interface IndexOverlayProps {
  onClose: () => void;
  onSelectFilm: (filmId: string) => void;
}

const SORT_LABELS: Array<{ id: SortField; label: string }> = [
  { id: 'watchedAt', label: 'Latest watched' },
  { id: 'title', label: 'Title' },
  { id: 'rating', label: 'Rating' },
  { id: 'year', label: 'Release year' },
  { id: 'runtime', label: 'Runtime' },
  { id: 'loggedAt', label: 'Date added' },
];

export function IndexOverlay({ onClose, onSelectFilm }: IndexOverlayProps) {
  const snapshot = useLibrarySnapshot({ seedIfEmpty: true });
  const [filters, setFilters] = useState<FilterState>(() => getDefaultFilterState());
  const [controlsOpen, setControlsOpen] = useState(false);
  const [audioState, setAudioState] = useState<GalleryAudioSnapshot>(() => sensory.getState());

  useEffect(() => sensory.subscribe(setAudioState), []);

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
  const languages = useMemo(() => getAvailableLanguages(allEntries), [allEntries]);
  const actors = useMemo(() => getAvailableActors(allEntries), [allEntries]);
  const franchises = useMemo(() => getAvailableFranchises(allEntries), [allEntries]);

  const activeFilterCount = [
    filters.collection !== 'all',
    filters.mediaType !== 'all',
    filters.decade !== 'all',
    filters.genre !== 'all',
    filters.language !== 'all',
    filters.actor !== 'all',
    filters.franchise !== 'all',
    filters.devotional !== 'all',
    filters.sortBy !== 'watchedAt' || filters.sortDir !== 'desc',
  ].filter(Boolean).length;

  const handlePickTonight = () => {
    const pool =
      visibleEntries.filter((item) => item.film.status === 'watchlist').length > 0
        ? visibleEntries.filter((item) => item.film.status === 'watchlist')
        : visibleEntries;
    if (pool.length === 0) return;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    sensory.hapticInspect();
    onSelectFilm(chosen.film.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Film Index"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-5 py-7 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-6xl space-y-6">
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

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                sensory.hapticStep();
                setControlsOpen((prev) => !prev);
              }}
              aria-expanded={controlsOpen}
              className={`font-ui inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
                controlsOpen || activeFilterCount > 0
                  ? 'border-emerald bg-emerald/12 text-ivory'
                  : 'border-emerald/25 text-ash hover:border-emerald/55 hover:text-ivory'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-emerald" aria-hidden="true" />
              <span>Controls</span>
              {activeFilterCount > 0 ? (
                <span className="rounded-full bg-emerald px-2 py-0.5 text-[11px] font-semibold text-[#FDF7EC] tabular-nums">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>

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
        </div>

        {/* Clean search + quick scope strip */}
        <div className="font-ui flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-emerald/15 pb-3 text-sm">
          <label className="relative flex min-w-[220px] flex-1 items-center gap-2 text-ash">
            <Search className="h-4 w-4 shrink-0 text-emerald" strokeWidth={1.6} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search title, actor, director, language, or universe..."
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
          </div>
        </div>

        {/* Calm Atelier Controls Drawer (hidden by default so gallery stays serene) */}
        {controlsOpen ? (
          <section
            aria-label="Catalogue Control Panel"
            className="font-ui space-y-5 rounded-[6px] border border-emerald/15 bg-[#F4DFBA]/45 p-5 text-sm"
          >
            {/* Top utility header: Salon Audio + Reset */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald/12 pb-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ash">
                  Atelier Controls
                </span>
                <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-emerald/20 bg-[#FDF7EC]/75 px-2.5 py-1 text-xs sm:rounded-full">
                  <Music2 className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={() => void sensory.prevTrack()}
                    className="rounded-full p-1 text-ash hover:text-ivory"
                  >
                    <SkipBack className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void sensory.toggleMusic()}
                    className="inline-flex items-center gap-1.5 px-1 font-medium text-ivory hover:text-emerald"
                  >
                    {audioState.playing && !audioState.muted ? (
                      <Pause className="h-3 w-3 text-emerald" aria-hidden="true" />
                    ) : (
                      <Play className="h-3 w-3 text-emerald" aria-hidden="true" />
                    )}
                    <span>{audioState.trackTitle}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next track"
                    onClick={() => void sensory.nextTrack()}
                    className="rounded-full p-1 text-ash hover:text-ivory"
                  >
                    <SkipForward className="h-3 w-3" aria-hidden="true" />
                  </button>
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
                            ? 'rounded-full bg-emerald px-2 py-0.5 text-[11px] font-medium text-[#FDF7EC]'
                            : 'rounded-full px-2 py-0.5 text-[11px] text-ash hover:text-ivory'
                        }
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {hasActiveAttributeFilter(filters) ||
              filters.sortBy !== 'watchedAt' ||
              filters.sortDir !== 'desc' ? (
                <button
                  type="button"
                  onClick={() => setFilters(getDefaultFilterState())}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald underline underline-offset-4"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset all
                </button>
              ) : null}
            </div>

            {/* Clean single architectural grid of bare editorial selectors */}
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
              <div className="space-y-1">
                <label htmlFor="idx-type" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Format
                </label>
                <select
                  id="idx-type"
                  value={filters.mediaType}
                  onChange={(e) => setFilters({ ...filters, mediaType: e.target.value as FilterState['mediaType'] })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
                >
                  <option value="all" className="bg-cream text-ivory">
                    All formats
                  </option>
                  <option value="movie" className="bg-cream text-ivory">
                    Films
                  </option>
                  <option value="tv" className="bg-cream text-ivory">
                    TV Series
                  </option>
                  <option value="anime" className="bg-cream text-ivory">
                    Anime
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-sort" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Sorted order
                </label>
                <div className="flex items-center gap-1 border-b border-emerald/20">
                  <select
                    id="idx-sort"
                    value={filters.sortBy}
                    onChange={(e) => setFilters({ ...filters, sortBy: e.target.value as SortField })}
                    className="min-h-[36px] min-w-0 flex-1 bg-transparent text-ivory focus:outline-none"
                  >
                    {SORT_LABELS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-cream text-ivory">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setFilters({ ...filters, sortDir: filters.sortDir === 'asc' ? 'desc' : 'asc' })
                    }
                    title={`Order: ${filters.sortDir === 'asc' ? 'Ascending' : 'Descending'}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-emerald hover:bg-emerald/10"
                  >
                    <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
                    {filters.sortDir === 'asc' ? 'Asc' : 'Desc'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-tone" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Tone
                </label>
                <select
                  id="idx-tone"
                  value={filters.devotional}
                  onChange={(e) =>
                    setFilters({ ...filters, devotional: e.target.value as FilterState['devotional'] })
                  }
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
                >
                  <option value="all" className="bg-cream text-ivory">
                    All tones
                  </option>
                  <option value="devotional" className="bg-cream text-ivory">
                    Devotional
                  </option>
                  <option value="non-devotional" className="bg-cream text-ivory">
                    Non-devotional
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-language" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Language
                </label>
                <select
                  id="idx-language"
                  value={filters.language}
                  onChange={(e) => setFilters({ ...filters, language: e.target.value })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
                >
                  <option value="all" className="bg-cream text-ivory">
                    All ({allEntries.length})
                  </option>
                  {languages.map((lang) => (
                    <option key={lang.label} value={lang.label} className="bg-cream text-ivory">
                      {lang.label} ({lang.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-universe" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Universe / Trilogy
                </label>
                <select
                  id="idx-universe"
                  value={filters.franchise}
                  onChange={(e) => setFilters({ ...filters, franchise: e.target.value })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
                >
                  <option value="all" className="bg-cream text-ivory">
                    All universes
                  </option>
                  {franchises.map((uni) => (
                    <option key={uni} value={uni} className="bg-cream text-ivory">
                      {uni}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-actor" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Major actor
                </label>
                <select
                  id="idx-actor"
                  value={filters.actor}
                  onChange={(e) => setFilters({ ...filters, actor: e.target.value })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
                >
                  <option value="all" className="bg-cream text-ivory">
                    All actors
                  </option>
                  {actors.map((a) => (
                    <option key={a.label} value={a.label} className="bg-cream text-ivory">
                      {a.label} ({a.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-genre" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Genre
                </label>
                <select
                  id="idx-genre"
                  value={filters.genre}
                  onChange={(e) => setFilters({ ...filters, genre: e.target.value })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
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

              <div className="space-y-1">
                <label htmlFor="idx-decade" className="font-mono block text-[10px] uppercase tracking-[0.14em] text-ash">
                  Decade
                </label>
                <select
                  id="idx-decade"
                  value={filters.decade}
                  onChange={(e) => setFilters({ ...filters, decade: e.target.value })}
                  className="min-h-[36px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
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
              </div>
            </div>
          </section>
        ) : null}

        {/* Contact sheet of bare 2:3 glowing film posters: full title always visible */}
        {visibleEntries.length === 0 ? (
          <p className="py-12 text-xl text-ash">No films match this filter.</p>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleEntries.map((entry) => {
              const { film, rating, watchCount, catalogNumber } = entry;
              const posterSrc = resolvePosterImageSrc(film, 'w342');
              return (
                <button
                  key={film.id}
                  type="button"
                  onClick={() => {
                    sensory.hapticStep();
                    onSelectFilm(film.id);
                  }}
                  className="group relative flex flex-col text-left focus-visible:outline-2"
                >
                  <div className="relative w-full" style={{ aspectRatio: '2 / 3' }}>
                    {/* Subtle optical disc peek behind the sleeve on hover */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-1 aspect-square w-[76%] -translate-y-1/2 rounded-full border border-[#F8E7C9]/35 opacity-0 shadow-md transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2.5 group-hover:rotate-12 group-hover:opacity-90"
                      style={{
                        background:
                          'conic-gradient(from 40deg, #052e23 0deg, #064e3b 60deg, #e8cfa4 130deg, #07281e 210deg, #f8e7c9 280deg, #052e23 360deg)',
                      }}
                    />

                    <div className="relative h-full w-full overflow-hidden rounded-r-[4px] rounded-l-[2px] bg-[#064E3B] shadow-[0_14px_26px_rgba(3,46,35,0.18)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1.5 group-hover:shadow-[0_22px_38px_rgba(3,46,35,0.28)]">
                      {posterSrc ? (
                        <img
                          src={posterSrc}
                          alt={`${film.title} poster`}
                          width={272}
                          height={408}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : null}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 w-[10px] bg-gradient-to-r from-[#032E23]/48 via-[#F8E7C9]/14 to-transparent"
                      />
                    </div>
                  </div>
                  <div className="mt-2.5 space-y-1">
                    <span className="font-mono block text-[9px] uppercase tracking-[0.16em] text-tungsten tabular-nums">
                      NO. {String(catalogNumber).padStart(3, '0')}
                      {(film.mediaType ?? 'movie') === 'anime'
                        ? ' · ANIME'
                        : film.mediaType === 'tv'
                          ? ' · SERIES'
                          : ' · FILM'}
                    </span>
                    <span className="block break-words text-base leading-snug text-ivory transition group-hover:italic group-hover:text-emerald sm:text-lg">
                      {film.title}
                    </span>
                    <div className="font-ui flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
                      <span className="min-w-0 flex-1 truncate">
                        {[
                          film.director,
                          film.year ? String(film.year) : null,
                          film.language,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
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
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
