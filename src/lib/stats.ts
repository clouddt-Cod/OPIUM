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
  languageBreakdown: BarDatum[];
  devotionalCount: number;
  nonDevotionalCount: number;
  movieCount: number;
  tvCount: number;
  animeCount: number;
  decades: BarDatum[];
  monthlyScreenings: BarDatum[];
  formatBreakdown: Array<{ format: WatchFormat; count: number }>;
}

export function resolveWatchRuntimeMinutes(film?: Film, watch?: Watch): number {
  if (!film) return 0;
  if (watch?.watchRuntimeMinutes && watch.watchRuntimeMinutes > 0) {
    return watch.watchRuntimeMinutes;
  }
  if (watch?.episodesWatched && watch.episodesWatched > 0 && film.episodeRuntime && film.episodeRuntime > 0) {
    return watch.episodesWatched * film.episodeRuntime;
  }
  if (film.runtime && film.runtime > 0) {
    return film.runtime;
  }
  if (film.episodeRuntime && film.episodeCount) {
    return film.episodeRuntime * film.episodeCount;
  }
  return film.episodeRuntime ?? 0;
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
  const filmById = new Map<string, Film>(activeFilms.map((f) => [f.id, f]));
  const watchedFilmById = new Map<string, Film>(
    activeFilms.filter((f) => f.status === 'watched').map((f) => [f.id, f]),
  );

  // Only count watches belonging to films currently marked watched so watchlist returns don't skew metrics
  const watchedWatches = watches.filter(
    (w) => !w.deletedAt && watchedFilmById.has(w.filmId),
  );

  const watchedFilms = watchedFilmById.size;
  const watchlistFilms = activeFilms.filter((f) => f.status === 'watchlist').length;
  const favoriteCount = activeFilms.filter((f) => f.favorite).length;

  const watchesByFilm = new Map<string, Watch[]>();
  let totalRuntimeMinutes = 0;

  const currentYear = referenceDate.getUTCFullYear();
  const watchedThisYearFilmIds = new Set<string>();

  const formatMap = new Map<WatchFormat, number>([
    ['Cinema', 0],
    ['Streaming', 0],
    ['Home Media', 0],
    ['Festival', 0],
  ]);

  for (const watch of watchedWatches) {
    const list = watchesByFilm.get(watch.filmId);
    if (list) {
      list.push(watch);
    } else {
      watchesByFilm.set(watch.filmId, [watch]);
    }
    const film = filmById.get(watch.filmId);
    totalRuntimeMinutes += resolveWatchRuntimeMinutes(film, watch);
    const watchYear = Number.parseInt(watch.watchedAt.slice(0, 4), 10);
    if (watchYear === currentYear) {
      watchedThisYearFilmIds.add(watch.filmId);
    }
    formatMap.set(watch.format, (formatMap.get(watch.format) ?? 0) + 1);
  }

  // Mean rating calculated fairly per unique watched film (latest rated screening)
  let ratingSum = 0;
  let ratedCount = 0;
  let rewatchCount = 0;

  for (const filmWatches of watchesByFilm.values()) {
    if (filmWatches.length > 1) {
      rewatchCount += filmWatches.length - 1;
    }
    const sorted = [...filmWatches].sort((a, b) => b.watchedAt.localeCompare(a.watchedAt));
    const rated = sorted.find((w) => typeof w.rating === 'number' && w.rating > 0);
    if (rated && typeof rated.rating === 'number') {
      ratingSum += rated.rating;
      ratedCount += 1;
    }
  }

  // Count watched films with no watch row at least once in runtime if any exist
  for (const [filmId, film] of watchedFilmById.entries()) {
    if (!watchesByFilm.has(filmId)) {
      totalRuntimeMinutes += resolveWatchRuntimeMinutes(film);
    }
  }

  const filmsThisYear = watchedThisYearFilmIds.size;

  const genreCounts = new Map<string, number>();
  const directorCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();
  const languageCounts = new Map<string, number>();
  let devotionalCount = 0;
  let nonDevotionalCount = 0;
  let movieCount = 0;
  let tvCount = 0;
  let animeCount = 0;

  for (const film of activeFilms) {
    const mType = film.mediaType ?? 'movie';
    if (mType === 'anime') animeCount += 1;
    else if (mType === 'tv') tvCount += 1;
    else movieCount += 1;

    const langLabel = film.language?.trim() || 'Unspecified';
    languageCounts.set(langLabel, (languageCounts.get(langLabel) ?? 0) + 1);

    if (film.devotional) {
      devotionalCount += 1;
    } else {
      nonDevotionalCount += 1;
    }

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

  const sortDesc = (entries: Iterable<[string, number]>, limit?: number): BarDatum[] => {
    const sorted = [...entries]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count }));
    return typeof limit === 'number' ? sorted.slice(0, limit) : sorted;
  };

  const monthBuckets: Array<{ key: string; label: string; count: number }> = [];
  for (let offset = 11; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() - offset, 1));
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthBuckets.push({ key: `${yyyy}-${mm}`, label, count: 0 });
  }
  const monthLookup = new Map(monthBuckets.map((item) => [item.key, item]));

  for (const watch of watchedWatches) {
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
    totalScreenings: watchedWatches.length,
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
    languageBreakdown: sortDesc(languageCounts.entries()),
    devotionalCount,
    nonDevotionalCount,
    movieCount,
    tvCount,
    animeCount,
    decades: [...decadeCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count })),
    monthlyScreenings: monthBuckets.map(({ label, count }) => ({ label, count })),
    formatBreakdown: [...formatMap.entries()].map(([format, count]) => ({ format, count })),
  };
}
