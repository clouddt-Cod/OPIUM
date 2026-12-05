export type WatchFormat = 'Cinema' | 'Streaming' | 'Home Media' | 'Festival';

export type ShelfStatus = 'watched' | 'watchlist';

export type MediaType = 'movie' | 'tv' | 'anime';

export interface Film {
  id: string;
  tmdbId?: number;
  mediaType?: MediaType;
  seasonNumber?: number;
  seasonName?: string;
  episodeCount?: number;
  episodeRuntime?: number;
  totalSeasons?: number;
  title: string;
  year?: number;
  director?: string;
  runtime?: number;
  posterPath?: string;
  posterDataUrl?: string;
  backdropPath?: string;
  tagline?: string;
  genres: string[];
  language?: string;
  actors?: string[];
  franchise?: string;
  devotional?: boolean;
  spineColor: string;
  spineInk?: string;
  paletteExtracted?: boolean;
  status: ShelfStatus;
  favorite?: boolean;
  listIds?: string[];
  synopsis?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  syncSeq: number;
}

export interface Watch {
  id: string;
  filmId: string;
  watchedAt: string;
  rating?: number;
  format: WatchFormat;
  watchedWith?: string;
  privateNote?: string;
  rewatch?: boolean;
  seasonNumber?: number;
  seasonLabel?: string;
  episodesWatched?: number;
  episodeRange?: string;
  watchRuntimeMinutes?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  syncSeq: number;
}

export interface FilmList {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  syncSeq: number;
}

export interface Settings {
  id: 'owner';
  heroHeading: string;
  ownerName: string;
  updatedAt: string;
}

export interface ShelfFilm {
  film: Film;
  watches: Watch[];
  latestWatch?: Watch;
  watchCount: number;
  rating?: number;
  catalogNumber: number;
}

export type ViewMode = 'spines' | 'posters';

export type ShelfCollection = 'all' | 'watched' | 'watchlist' | `list:${string}`;

export type SortField = 'loggedAt' | 'watchedAt' | 'year' | 'rating' | 'title' | 'runtime';

export interface FilterState {
  search: string;
  collection: ShelfCollection;
  mediaType: 'all' | MediaType;
  decade: string;
  genre: string;
  director: string;
  language: string;
  actor: string;
  franchise: string;
  devotional: 'all' | 'devotional' | 'non-devotional';
  minRating: number;
  sortBy: SortField;
  sortDir: 'asc' | 'desc';
}

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
}

export interface LibrarySnapshot {
  films: Film[];
  watches: Watch[];
  lists: FilmList[];
  settings: Settings;
  pendingOutboxCount: number;
  lastSyncSeq: number;
  hasSeededSample: boolean;
  currentUser: UserAccount | null;
  publicOwner?: { username: string; displayName: string } | null;
}

export interface LibraryBackupPayload {
  version: 1;
  exportedAt: string;
  settings: Settings;
  lists: FilmList[];
  films: Film[];
  watches: Watch[];
}
