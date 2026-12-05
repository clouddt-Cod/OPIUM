import type { Film, FilmList, FilterState, ShelfFilm, Watch } from '@/data/types';

export const PRESET_UNIVERSES = [
  'MCU',
  'DC',
  'The Matrix Trilogy',
  'The Dark Knight Trilogy',
] as const;

export function getDefaultFilterState(): FilterState {
  return {
    search: '',
    collection: 'all',
    mediaType: 'all',
    decade: 'all',
    genre: 'all',
    director: 'all',
    language: 'all',
    actor: 'all',
    franchise: 'all',
    devotional: 'all',
    minRating: 0,
    sortBy: 'watchedAt',
    sortDir: 'desc',
  };
}

export function buildShelfFilms(films: Film[], watches: Watch[]): ShelfFilm[] {
  const watchesByFilm = new Map<string, Watch[]>();
  for (const watch of watches) {
    if (watch.deletedAt) {
      continue;
    }
    const existing = watchesByFilm.get(watch.filmId);
    if (existing) {
      existing.push(watch);
    } else {
      watchesByFilm.set(watch.filmId, [watch]);
    }
  }

  const activeFilms = films
    .filter((film) => !film.deletedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return activeFilms.map((film, index) => {
    const filmWatches = [...(watchesByFilm.get(film.id) ?? [])].sort((a, b) =>
      b.watchedAt.localeCompare(a.watchedAt),
    );
    const latestWatch = filmWatches[0];
    const ratedWatch = filmWatches.find((item) => typeof item.rating === 'number');
    return {
      film,
      watches: filmWatches,
      latestWatch,
      watchCount: filmWatches.length,
      rating: ratedWatch?.rating,
      catalogNumber: index + 1,
    };
  });
}

export function getYearDecade(year?: number): string | undefined {
  if (!year || !Number.isFinite(year)) {
    return undefined;
  }
  const base = Math.floor(year / 10) * 10;
  return `${base}s`;
}

export function getAvailableDecades(entries: ShelfFilm[]): string[] {
  const set = new Set<string>();
  for (const entry of entries) {
    const decade = getYearDecade(entry.film.year);
    if (decade) {
      set.add(decade);
    }
  }
  return [...set].sort((a, b) => b.localeCompare(a));
}

export function getAvailableGenres(entries: ShelfFilm[]): string[] {
  const set = new Set<string>();
  for (const entry of entries) {
    for (const genre of entry.film.genres) {
      if (genre.trim()) {
        set.add(genre);
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function getAvailableDirectors(entries: ShelfFilm[]): string[] {
  const set = new Set<string>();
  for (const entry of entries) {
    if (entry.film.director?.trim()) {
      set.add(entry.film.director);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function getAvailableLanguages(entries: ShelfFilm[]): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const lang = entry.film.language?.trim();
    if (lang) {
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => ({ label, count }));
}

export function getAvailableActors(entries: ShelfFilm[]): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const actor of entry.film.actors ?? []) {
      const clean = actor.trim();
      if (clean) {
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => ({ label, count }));
}

export function matchesUniverseTag(film: Film, targetUniverse: string): boolean {
  const target = targetUniverse.trim().toLowerCase();
  const franchise = (film.franchise ?? '').trim().toLowerCase();
  const title = film.title.trim().toLowerCase();

  if (franchise === target) return true;
  if (franchise && franchise.includes(target)) return true;

  if (target === 'mcu') {
    return (
      franchise.includes('marvel') ||
      franchise.includes('avengers') ||
      franchise.includes('iron man') ||
      franchise.includes('captain america') ||
      franchise.includes('thor') ||
      franchise.includes('guardians of the galaxy') ||
      franchise.includes('spider-man (mcu') ||
      /\b(iron man|avengers|thor:|captain america|guardians of the galaxy|doctor strange|black panther|ant-man|shang-chi|eternals)\b/.test(
        title,
      )
    );
  }

  if (target === 'dc') {
    return (
      franchise === 'dc' ||
      franchise.includes('dc ') ||
      franchise.includes('batman') ||
      franchise.includes('dark knight') ||
      franchise.includes('superman') ||
      franchise.includes('justice league') ||
      /\b(the batman|batman|dark knight|man of steel|aquaman|wonder woman|joker|justice league|shazam|suicide squad)\b/.test(
        title,
      )
    );
  }

  if (target === 'the matrix trilogy') {
    return franchise.includes('matrix') || /\bthe matrix\b/.test(title);
  }

  if (target === 'the dark knight trilogy') {
    return (
      franchise.includes('dark knight') ||
      /\b(batman begins|the dark knight)\b/.test(title)
    );
  }

  return false;
}

export function getAvailableFranchises(entries: ShelfFilm[]): string[] {
  const set = new Set<string>(PRESET_UNIVERSES);
  for (const entry of entries) {
    if (entry.film.franchise?.trim()) {
      set.add(entry.film.franchise.trim());
    }
  }
  return [...set];
}

export function matchesFilterState(
  entry: ShelfFilm,
  filters: FilterState,
  includeSearchAndCollection = true,
): boolean {
  const { film, rating } = entry;

  if (includeSearchAndCollection) {
    if (filters.collection === 'watched' && film.status !== 'watched') {
      return false;
    }
    if (filters.collection === 'watchlist' && film.status !== 'watchlist') {
      return false;
    }
    if (filters.collection.startsWith('list:')) {
      const targetListId = filters.collection.slice(5);
      if (!(film.listIds ?? []).includes(targetListId)) {
        return false;
      }
    }

    if (filters.mediaType !== 'all') {
      if ((film.mediaType ?? 'movie') !== filters.mediaType) {
        return false;
      }
    }

    const query = filters.search.trim().toLowerCase();
    if (query) {
      const haystack = [
        film.title,
        film.seasonName ?? '',
        film.mediaType ?? 'movie',
        film.director ?? '',
        film.language ?? '',
        film.franchise ?? '',
        ...(film.actors ?? []),
        film.year ? String(film.year) : '',
        ...film.genres,
        ...entry.watches.map((w) => w.watchedWith ?? ''),
      ]
        .join(' ')
        .toLowerCase();
      const fold = (s: string) =>
        s.replace(/[^a-z0-9\s]/g, ' ').replace(/([kgcjtdpbs])h/g, '$1').replace(/([a-z])\1+/g, '$1');
      if (!haystack.includes(query) && !fold(haystack).includes(fold(query))) {
        return false;
      }
    }
  }

  if (filters.decade !== 'all') {
    if (getYearDecade(film.year) !== filters.decade) {
      return false;
    }
  }

  if (filters.genre !== 'all') {
    if (!film.genres.includes(filters.genre)) {
      return false;
    }
  }

  if (filters.director !== 'all') {
    if (film.director !== filters.director) {
      return false;
    }
  }

  if (filters.language !== 'all') {
    if ((film.language ?? 'Unspecified') !== filters.language) {
      return false;
    }
  }

  if (filters.actor !== 'all') {
    if (!(film.actors ?? []).includes(filters.actor)) {
      return false;
    }
  }

  if (filters.franchise !== 'all') {
    if (!matchesUniverseTag(film, filters.franchise)) {
      return false;
    }
  }

  if (filters.devotional === 'devotional' && !film.devotional) {
    return false;
  }

  if (filters.devotional === 'non-devotional' && film.devotional) {
    return false;
  }

  if (filters.minRating > 0) {
    if ((rating ?? 0) < filters.minRating) {
      return false;
    }
  }

  return true;
}

export function sortShelfFilms(entries: ShelfFilm[], filters: FilterState): ShelfFilm[] {
  const factor = filters.sortDir === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    switch (filters.sortBy) {
      case 'title':
        return a.film.title.localeCompare(b.film.title) * factor;
      case 'year':
        return ((a.film.year ?? 0) - (b.film.year ?? 0)) * factor;
      case 'runtime':
        return ((a.film.runtime ?? 0) - (b.film.runtime ?? 0)) * factor;
      case 'rating':
        return ((a.rating ?? 0) - (b.rating ?? 0)) * factor;
      case 'loggedAt':
        return a.film.createdAt.localeCompare(b.film.createdAt) * factor;
      case 'watchedAt':
      default: {
        const aDate = a.latestWatch?.watchedAt ?? a.film.createdAt;
        const bDate = b.latestWatch?.watchedAt ?? b.film.createdAt;
        return aDate.localeCompare(bDate) * factor;
      }
    }
  });
}

export function filterAndSortShelfFilms(entries: ShelfFilm[], filters: FilterState): ShelfFilm[] {
  return sortShelfFilms(
    entries.filter((entry) => matchesFilterState(entry, filters, true)),
    filters,
  );
}

export function hasActiveAttributeFilter(filters: FilterState): boolean {
  return (
    filters.mediaType !== 'all' ||
    filters.decade !== 'all' ||
    filters.genre !== 'all' ||
    filters.director !== 'all' ||
    filters.language !== 'all' ||
    filters.actor !== 'all' ||
    filters.franchise !== 'all' ||
    filters.devotional !== 'all' ||
    filters.minRating > 0 ||
    filters.search.trim().length > 0 ||
    filters.collection !== 'all'
  );
}

export function sanitizeListsForEntries(lists: FilmList[], entries: ShelfFilm[]): FilmList[] {
  const used = new Set<string>();
  for (const entry of entries) {
    for (const id of entry.film.listIds ?? []) {
      used.add(id);
    }
  }
  return lists.filter((list) => !list.deletedAt && used.has(list.id));
}
