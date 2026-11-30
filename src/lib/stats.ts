import type { Film, Watch, WatchFormat } from '@/data/types';

export interface BarDatum {
  label: string;
  count: number;
}

export interface LibraryStats {
  totalFilms: number;
  watchedFilms: number;
  watchlistFilms: number;
  totalScreenings: number;
  rewatchCount: number;
  favoriteCount: number;
  totalRuntimeMinutes: number;
  formattedRuntime: string;
  averageRating: number | null;
  ratedCount: number;
  filmsThisYear: number;
  currentYear: number;
  topGenres: BarDatum[];
  topDirectors: BarDatum[];
  decades: BarDatum[];
  monthlyScreenings: BarDatum[];
  formatBreakdown: Array<{ format: WatchFormat; count: number }>;
}

export function formatRuntimeHours(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${mins}m`;
}

export function computeLibraryStats(
  films: Film[],
  watches: Watch[],
  referenceDate = new Date(),
): LibraryStats {
  const activeFilms = films.filter((f) => !f.deletedAt);
  const activeFilmIds = new Set(activeFilms.map((f) => f.id));
  const activeWatches = watches.filter((w) => !w.deletedAt && activeFilmIds.has(w.filmId));

  const filmById = new Map<string, Film>(activeFilms.map((f) => [f.id, f]));

  const watchedFilms = activeFilms.filter((f) => f.status === 'watched').length;
  const watchlistFilms = activeFilms.filter((f) => f.status === 'watchlist').length;
  const favoriteCount = activeFilms.filter((f) => f.favorite).length;

  const watchCountsPerFilm = new Map<string, number>();
  let totalRuntimeMinutes = 0;
  let ratingSum = 0;
  let ratedCount = 0;

  const currentYear = referenceDate.getUTCFullYear();
  let filmsThisYear = 0;
  const watchedThisYearFilmIds = new Set<string>();

  const formatMap = new Map<WatchFormat, number>([
    ['Cinema', 0],
    ['Streaming', 0],
    ['Home Media', 0],
    ['Festival', 0],
  ]);

  for (const watch of activeWatches) {
    watchCountsPerFilm.set(watch.filmId, (watchCountsPerFilm.get(watch.filmId) ?? 0) + 1);
    const film = filmById.get(watch.filmId);
    if (film?.runtime) {
      totalRuntimeMinutes += film.runtime;
    }
    if (typeof watch.rating === 'number' && watch.rating > 0) {
      ratingSum += watch.rating;
      ratedCount += 1;
    }
    const watchYear = Number.parseInt(watch.watchedAt.slice(0, 4), 10);
    if (watchYear === currentYear) {
      watchedThisYearFilmIds.add(watch.filmId);
    }
    formatMap.set(watch.format, (formatMap.get(watch.format) ?? 0) + 1);
  }

  filmsThisYear = watchedThisYearFilmIds.size;

  let rewatchCount = 0;
  for (const count of watchCountsPerFilm.values()) {
    if (count > 1) {
      rewatchCount += count - 1;
    }
  }

  const genreCounts = new Map<string, number>();
  const directorCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();

  for (const film of activeFilms) {
    if (film.status !== 'watched') {
      continue;
    }
    for (const genre of film.genres) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
    if (film.director?.trim()) {
      directorCounts.set(film.director, (directorCounts.get(film.director) ?? 0) + 1);
    }
    if (film.year) {
      const decade = `${Math.floor(film.year / 10) * 10}s`;
      decadeCounts.set(decade, (decadeCounts.get(decade) ?? 0) + 1);
    }
  }

  const sortDesc = (entries: Iterable<[string, number]>, limit: number): BarDatum[] =>
    [...entries]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([label, count]) => ({ label, count }));

  const monthBuckets: Array<{ key: string; label: string; count: number }> = [];
  for (let offset = 11; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() - offset, 1));
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthBuckets.push({ key: `${yyyy}-${mm}`, label, count: 0 });
  }
  const monthLookup = new Map(monthBuckets.map((item) => [item.key, item]));

  for (const watch of activeWatches) {
    const key = watch.watchedAt.slice(0, 7);
    const bucket = monthLookup.get(key);
    if (bucket) {
      bucket.count += 1;
    }
  }

  return {
    totalFilms: activeFilms.length,
    watchedFilms,
    watchlistFilms,
    totalScreenings: activeWatches.length,
    rewatchCount,
    favoriteCount,
    totalRuntimeMinutes,
    formattedRuntime: formatRuntimeHours(totalRuntimeMinutes),
    averageRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(1)) : null,
    ratedCount,
    filmsThisYear,
    currentYear,
    topGenres: sortDesc(genreCounts.entries(), 6),
    topDirectors: sortDesc(directorCounts.entries(), 6),
    decades: [...decadeCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count })),
    monthlyScreenings: monthBuckets.map(({ label, count }) => ({ label, count })),
    formatBreakdown: [...formatMap.entries()].map(([format, count]) => ({ format, count })),
  };
}
