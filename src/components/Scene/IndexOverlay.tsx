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

        {/* Collapsible Catalogue Control Panel (hidden by default so gallery stays calm) */}
        {controlsOpen ? (
          <section
            aria-label="Catalogue Control Panel"
            className="font-ui space-y-5 rounded-2xl border border-emerald/18 bg-[#F4DFBA]/55 p-5 text-sm shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald/12 pb-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ash">
                Catalogue Control Panel
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald/25 bg-[#FDF7EC]/75 px-2.5 py-1 text-xs">
                  <Music2 className="h-3.5 w-3.5 text-emerald" aria-hidden="true" />
                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={() => void sensory.prevTrack()}
                    className="rounded-full p-1 text-ash hover:text-ivory"
                  >
                    <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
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
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="mx-1 h-3.5 w-px bg-emerald/20" aria-hidden="true" />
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
            </div>

            {/* Row 1: Sorted Order + Genre + Decade + Actor + Devotional */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <label htmlFor="idx-sort" className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                  Sorted order
                </label>
                <div className="flex items-center gap-2 border-b border-emerald/20 pb-1">
                  <select
                    id="idx-sort"
                    value={filters.sortBy}
                    onChange={(e) => setFilters({ ...filters, sortBy: e.target.value as SortField })}
                    className="min-h-[36px] flex-1 bg-transparent text-ivory focus:outline-none"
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
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-emerald hover:bg-emerald/10"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {filters.sortDir === 'asc' ? 'Asc' : 'Desc'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="idx-genre" className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                  Genre
                </label>
                <select
                  id="idx-genre"
                  value={filters.genre}
                  onChange={(e) => setFilters({ ...filters, genre: e.target.value })}
                  className="min-h-[38px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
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
                <label htmlFor="idx-actor" className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                  Major actor
                </label>
                <select
                  id="idx-actor"
                  value={filters.actor}
                  onChange={(e) => setFilters({ ...filters, actor: e.target.value })}
                  className="min-h-[38px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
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
                <label htmlFor="idx-decade" className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                  Decade
                </label>
                <select
                  id="idx-decade"
                  value={filters.decade}
                  onChange={(e) => setFilters({ ...filters, decade: e.target.value })}
                  className="min-h-[38px] w-full border-b border-emerald/20 bg-transparent text-ivory focus:outline-none"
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

              <div className="space-y-1">
                <span className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                  Devotional tone
                </span>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'devotional', label: 'Devotional' },
                      { id: 'non-devotional', label: 'Non-devotional' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilters({ ...filters, devotional: opt.id })}
                      className={`rounded-full border px-2.5 py-1 text-xs transition ${
                        filters.devotional === opt.id
                          ? 'border-emerald bg-emerald text-[#FDF7EC]'
                          : 'border-emerald/25 text-ash hover:text-ivory'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Languages + Film Count */}
            <div className="space-y-2 border-t border-emerald/12 pt-3">
              <span className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                Language &amp; film counts
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, language: 'all' })}
                  className={`rounded-full border px-3 py-1 text-xs tabular-nums transition ${
                    filters.language === 'all'
                      ? 'border-emerald bg-emerald text-[#FDF7EC]'
                      : 'border-emerald/20 text-ash hover:text-ivory'
                  }`}
                >
                  All ({allEntries.length})
                </button>
                {languages.map((lang) => (
                  <button
                    key={lang.label}
                    type="button"
                    onClick={() => setFilters({ ...filters, language: lang.label })}
                    className={`rounded-full border px-3 py-1 text-xs tabular-nums transition ${
                      filters.language === lang.label
                        ? 'border-emerald bg-emerald text-[#FDF7EC]'
                        : 'border-emerald/20 text-ash hover:text-ivory'
                    }`}
                  >
                    {lang.label} ({lang.count})
                  </button>
                ))}
              </div>
            </div>

            {/* Row 3: Universe / Trilogies (MCU, DC, Matrix Trilogy, Dark Knight Trilogy, series) */}
            <div className="space-y-2 border-t border-emerald/12 pt-3">
              <span className="block text-[11px] uppercase tracking-[0.12em] text-ash">
                Universes &amp; trilogies
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, franchise: 'all' })}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    filters.franchise === 'all'
                      ? 'border-emerald bg-emerald text-[#FDF7EC]'
                      : 'border-emerald/20 text-ash hover:text-ivory'
                  }`}
                >
                  All universes
                </button>
                {franchises.map((uni) => (
                  <button
                    key={uni}
                    type="button"
                    onClick={() => setFilters({ ...filters, franchise: uni })}
                    className={`rounded-full border px-3 py-1 text-xs transition ${
                      filters.franchise === uni
                        ? 'border-emerald bg-emerald text-[#FDF7EC]'
                        : 'border-emerald/20 text-ash hover:text-ivory'
                    }`}
                  >
                    {uni}
                  </button>
                ))}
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
              const { film, rating, watchCount } = entry;
              const posterSrc = resolvePosterImageSrc(film, 'w342');
              return (
                <button
                  key={film.id}
                  type="button"
                  onClick={() => {
                    sensory.hapticStep();
                    onSelectFilm(film.id);
                  }}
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
                  <div className="mt-2.5 space-y-1">
                    <span className="block break-words text-base leading-snug text-ivory group-hover:text-tungsten sm:text-lg">
                      {film.title}
                    </span>
                    <div className="font-ui flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
                      <span className="truncate">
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
