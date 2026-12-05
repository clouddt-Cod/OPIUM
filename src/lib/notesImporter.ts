import { buildEditorialPosterDataUrl, SEED_FILM_SPECS } from '@/data/mockFilms';
import type { LibraryStore } from '@/data/libraryStore';
import type { MediaType } from '@/data/types';

export interface TvSeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount?: number;
  airDate?: string;
  posterPath?: string;
}

export interface TmdbCandidate {
  tmdbId: number;
  mediaType?: MediaType;
  originCountry?: string[];
  seasonNumber?: number;
  seasonName?: string;
  episodeCount?: number;
  episodeRuntime?: number;
  totalSeasons?: number;
  seasons?: TvSeasonSummary[];
  title: string;
  year?: number;
  director?: string;
  runtime?: number;
  genres: string[];
  language?: string;
  actors?: string[];
  franchise?: string;
  devotional?: boolean;
  keywords?: string[];
  posterPath?: string;
  backdropPath?: string;
  posterDataUrl?: string;
  synopsis?: string;
  spineColor?: string;
  spineInk?: string;
}

export interface MetadataPort {
  searchTitle(title: string, year?: number): Promise<TmdbCandidate[]>;
  fetchMovieDetails?(tmdbId: number): Promise<Partial<TmdbCandidate> | null>;
  fetchTvDetails?(tmdbId: number): Promise<Partial<TmdbCandidate> | null>;
  fetchTvSeasonDetails?(tmdbId: number, seasonNumber: number): Promise<Partial<TmdbCandidate> | null>;
}

const MCU_PATTERN =
  /\b(marvel cinematic universe|mcu|avengers|iron man|captain america|thor|guardians of the galaxy|doctor strange|black panther|ant-man|spider-man: homecoming|spider-man: far from home|spider-man: no way home|eternals|shang-chi)\b/i;
const DARK_KNIGHT_PATTERN = /\b(batman begins|the dark knight|the dark knight rises)\b/i;
const DC_PATTERN =
  /\b(dc extended universe|dceu|dc studios|dc comics|justice league|man of steel|aquaman|wonder woman|shazam|black adam|the flash|the batman|suicide squad)\b/i;
const MATRIX_PATTERN = /\b(the matrix|the matrix reloaded|the matrix revolutions|the matrix resurrections)\b/i;
const DEVOTIONAL_TITLE_OR_KEYWORD_PATTERN =
  /\b(devotional|bhakti|annamayya|bhakta kannappa|kannappa|sri ramadasu|ramadasu|shirdi sai|om namo|venkateswara mahatyam|sarvam shakthi mayam|maha shakti peethas|karthikeya|kantara|ramayana|mahabharata|hindu mythology|saint-poet|saint composer)\b/i;

export function autoClassifyFilm(input: {
  title?: string;
  genres?: string[];
  synopsis?: string;
  keywords?: string[];
  franchise?: string;
  devotional?: boolean;
}): { franchise?: string; devotional: boolean } {
  const combined = [
    input.title ?? '',
    input.franchise ?? '',
    ...(input.genres ?? []),
    ...(input.keywords ?? []),
    input.synopsis ?? '',
  ]
    .join(' ')
    .trim();

  const titleAndKeywords = [input.title ?? '', ...(input.keywords ?? [])].join(' ');
  const strictSynopsisMatch = /\b(devotional|bhakti|maha shakti peethas|lord venkateswara|lord rama|hindu mythology|saint-poet)\b/i.test(
    input.synopsis ?? '',
  );

  let franchise = input.franchise?.trim() || undefined;
  if (MCU_PATTERN.test(combined)) {
    franchise = 'MCU';
  } else if (DARK_KNIGHT_PATTERN.test(combined)) {
    franchise = 'The Dark Knight Trilogy';
  } else if (DC_PATTERN.test(combined)) {
    franchise = 'DC';
  } else if (MATRIX_PATTERN.test(combined)) {
    franchise = 'The Matrix Trilogy';
  }

  const devotional =
    Boolean(input.devotional) ||
    DEVOTIONAL_TITLE_OR_KEYWORD_PATTERN.test(titleAndKeywords) ||
    strictSynopsisMatch;
  return { franchise, devotional };
}

const SUPPLEMENTAL_CATALOG: TmdbCandidate[] = [
  {
    tmdbId: 278,
    title: 'The Shawshank Redemption',
    year: 1994,
    director: 'Frank Darabont',
    runtime: 142,
    genres: ['Drama', 'Crime'],
    synopsis: 'Two imprisoned men bond over decades inside Shawshank State Penitentiary.',
    spineColor: 'oklch(0.49 0.08 240)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 129,
    mediaType: 'anime',
    title: 'Spirited Away',
    year: 2001,
    director: 'Hayao Miyazaki',
    runtime: 125,
    language: 'Japanese',
    genres: ['Animation', 'Fantasy'],
    synopsis: 'A young girl enters a spirit bathhouse to rescue her parents.',
    spineColor: 'oklch(0.56 0.14 25)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 372058,
    mediaType: 'anime',
    title: 'Your Name.',
    year: 2016,
    director: 'Makoto Shinkai',
    runtime: 106,
    language: 'Japanese',
    genres: ['Animation', 'Romance'],
    synopsis: 'Two teenagers discover they intermittently swap bodies across Japan.',
    spineColor: 'oklch(0.55 0.14 255)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 1429,
    mediaType: 'anime',
    title: 'Attack on Titan',
    year: 2013,
    director: 'Hajime Isayama',
    episodeRuntime: 24,
    episodeCount: 89,
    totalSeasons: 4,
    runtime: 2136,
    language: 'Japanese',
    genres: ['Animation', 'Action & Adventure', 'Sci-Fi & Fantasy'],
    seasons: [
      { seasonNumber: 1, name: 'Season 1', episodeCount: 25 },
      { seasonNumber: 2, name: 'Season 2', episodeCount: 12 },
      { seasonNumber: 3, name: 'Season 3', episodeCount: 22 },
      { seasonNumber: 4, name: 'The Final Season', episodeCount: 30 },
    ],
    synopsis: 'Inside concentric walls, humanity defends itself against towering Titans.',
    spineColor: 'oklch(0.42 0.10 35)',
    spineInk: 'oklch(0.96 0.01 75)',
  },
  {
    tmdbId: 209867,
    mediaType: 'anime',
    title: "Frieren: Beyond Journey's End",
    year: 2023,
    director: 'Keiichiro Saito',
    episodeRuntime: 24,
    episodeCount: 28,
    totalSeasons: 1,
    runtime: 672,
    language: 'Japanese',
    genres: ['Animation', 'Drama', 'Action & Adventure'],
    seasons: [{ seasonNumber: 1, name: 'Season 1', episodeCount: 28 }],
    synopsis: 'An elven mage journeys north to understand memory, time, and the companions she outlived.',
    spineColor: 'oklch(0.62 0.09 190)',
    spineInk: 'oklch(0.16 0.02 60)',
  },
  {
    tmdbId: 76331,
    mediaType: 'tv',
    title: 'Succession',
    year: 2018,
    director: 'Jesse Armstrong',
    episodeRuntime: 60,
    episodeCount: 39,
    totalSeasons: 4,
    runtime: 2340,
    language: 'English',
    genres: ['Drama'],
    seasons: [
      { seasonNumber: 1, name: 'Season 1', episodeCount: 10 },
      { seasonNumber: 2, name: 'Season 2', episodeCount: 10 },
      { seasonNumber: 3, name: 'Season 3', episodeCount: 9 },
      { seasonNumber: 4, name: 'Season 4', episodeCount: 10 },
    ],
    synopsis: 'The dysfunctional Roy family spars for control of a global media empire.',
    spineColor: 'oklch(0.38 0.04 230)',
    spineInk: 'oklch(0.96 0.01 75)',
  },
  {
    tmdbId: 1396,
    mediaType: 'tv',
    title: 'Breaking Bad',
    year: 2008,
    director: 'Vince Gilligan',
    episodeRuntime: 47,
    episodeCount: 62,
    totalSeasons: 5,
    runtime: 2914,
    language: 'English',
    genres: ['Drama', 'Crime'],
    seasons: [
      { seasonNumber: 1, name: 'Season 1', episodeCount: 7 },
      { seasonNumber: 2, name: 'Season 2', episodeCount: 13 },
      { seasonNumber: 3, name: 'Season 3', episodeCount: 13 },
      { seasonNumber: 4, name: 'Season 4', episodeCount: 13 },
      { seasonNumber: 5, name: 'Season 5', episodeCount: 16 },
    ],
    synopsis: 'A chemistry teacher turns to manufacturing methamphetamine in Albuquerque.',
    spineColor: 'oklch(0.46 0.12 145)',
    spineInk: 'oklch(0.96 0.01 75)',
  },
  {
    tmdbId: 95396,
    mediaType: 'tv',
    title: 'Severance',
    year: 2022,
    director: 'Dan Erickson',
    episodeRuntime: 52,
    episodeCount: 19,
    totalSeasons: 2,
    runtime: 988,
    language: 'English',
    genres: ['Drama', 'Mystery', 'Sci-Fi & Fantasy'],
    seasons: [
      { seasonNumber: 1, name: 'Season 1', episodeCount: 9 },
      { seasonNumber: 2, name: 'Season 2', episodeCount: 10 },
    ],
    synopsis: 'Office workers surgically divide work memories from personal life.',
    spineColor: 'oklch(0.50 0.09 210)',
    spineInk: 'oklch(0.96 0.01 75)',
  },
  {
    tmdbId: 228318,
    mediaType: 'tv',
    title: 'Sarvam Shakthi Mayam',
    year: 2023,
    director: 'BVS Ravi',
    episodeRuntime: 30,
    episodeCount: 10,
    totalSeasons: 1,
    runtime: 300,
    language: 'Telugu',
    genres: ['Drama'],
    devotional: true,
    posterPath: '/AhTMk8mUaqOjqkcSBdtbCy71dax.jpg',
    backdropPath: '/kHpQlyjuBEnaMJAiC6mDhCAUvoY.jpg',
    seasons: [{ seasonNumber: 1, name: 'Season 1', episodeCount: 10 }],
    synopsis:
      'The personal journey of an atheist writer and a dysfunctional family as they embark on a pilgrimage to visit all 18 Maha Shakti Peethas.',
    spineColor: 'oklch(0.52 0.14 42)',
    spineInk: 'oklch(0.96 0.01 75)',
  },
  {
    tmdbId: 545611,
    title: 'Everything Everywhere All at Once',
    year: 2022,
    director: 'Daniel Kwan & Daniel Scheinert',
    runtime: 139,
    genres: ['Sci-Fi', 'Action'],
    synopsis: 'A laundromat owner taps into multiverse skills during an IRS audit.',
    spineColor: 'oklch(0.58 0.15 45)',
    spineInk: 'oklch(0.16 0.02 60)',
  },
  {
    tmdbId: 4935,
    title: "Howl's Moving Castle",
    year: 2004,
    director: 'Hayao Miyazaki',
    runtime: 119,
    genres: ['Animation', 'Fantasy'],
    synopsis: 'A cursed hatmaker takes refuge in a wandering wizard’s steam-powered castle.',
    spineColor: 'oklch(0.53 0.13 215)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 155,
    title: 'The Dark Knight',
    year: 2008,
    director: 'Christopher Nolan',
    runtime: 152,
    genres: ['Action', 'Crime'],
    synopsis: 'Batman confronts chaos in Gotham when the Joker targets the city’s institutions.',
    spineColor: 'oklch(0.39 0.04 250)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 38,
    title: 'Eternal Sunshine of the Spotless Mind',
    year: 2004,
    director: 'Michel Gondry',
    runtime: 108,
    genres: ['Drama', 'Sci-Fi'],
    synopsis: 'A couple undergoes a clinical procedure to erase memories of their relationship.',
    spineColor: 'oklch(0.56 0.14 235)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
];

function normalizePhoneticText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/([kgcjtdpbs])h/g, '$1')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildLocalCatalog(): TmdbCandidate[] {
  const seen = new Set<string>();
  const merged: TmdbCandidate[] = [];

  for (const cand of SUPPLEMENTAL_CATALOG) {
    const key = `${cand.mediaType ?? 'movie'}:${cand.tmdbId}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(cand);
    }
  }

  for (const spec of SEED_FILM_SPECS) {
    const key = `${spec.mediaType ?? 'movie'}:${spec.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      tmdbId: spec.tmdbId,
      mediaType: spec.mediaType,
      seasonNumber: spec.seasonNumber,
      seasonName: spec.seasonName,
      episodeCount: spec.episodeCount,
      episodeRuntime: spec.episodeRuntime,
      totalSeasons: spec.totalSeasons,
      title: spec.title,
      year: spec.year,
      director: spec.director,
      runtime: spec.runtime,
      genres: spec.genres,
      language: spec.language,
      actors: spec.actors,
      franchise: spec.franchise,
      devotional: spec.devotional,
      posterDataUrl: buildEditorialPosterDataUrl({
        title: spec.title,
        year: spec.year,
        director: spec.director,
        accentHex: spec.accentHex,
        bgHex: spec.bgHex,
        motif: spec.motif,
      }),
      synopsis: spec.synopsis,
      spineColor: spec.spineColor,
      spineInk: spec.spineInk,
    });
  }

  return merged;
}

export class MockMetadataAdapter implements MetadataPort {
  private readonly catalog = buildLocalCatalog();

  async fetchMovieDetails(tmdbId: number): Promise<Partial<TmdbCandidate> | null> {
    const match = this.catalog.find((c) => c.tmdbId === tmdbId && (c.mediaType ?? 'movie') === 'movie');
    return match ?? null;
  }

  async fetchTvDetails(tmdbId: number): Promise<Partial<TmdbCandidate> | null> {
    const match = this.catalog.find((c) => c.tmdbId === tmdbId && (c.mediaType ?? 'movie') !== 'movie');
    if (!match) return null;
    const seasons: TvSeasonSummary[] = match.seasons ?? [
      {
        seasonNumber: match.seasonNumber ?? 1,
        name: match.seasonName ?? `Season ${match.seasonNumber ?? 1}`,
        episodeCount: match.episodeCount,
        airDate: match.year ? `${match.year}-01-01` : undefined,
        posterPath: match.posterPath,
      },
    ];
    return { ...match, seasons };
  }

  async searchTitle(title: string, year?: number): Promise<TmdbCandidate[]> {
    const query = title.trim().toLowerCase();
    const phoneticQuery = normalizePhoneticText(title);
    if (!query) {
      return [];
    }

    const scored = this.catalog
      .map((candidate) => {
        const candidateTitle = candidate.title.toLowerCase();
        const phoneticCand = normalizePhoneticText(candidate.title);
        let score = 0;
        if (candidateTitle === query || (phoneticQuery && phoneticCand === phoneticQuery)) {
          score += 1;
        } else if (
          candidateTitle.includes(query) ||
          query.includes(candidateTitle) ||
          (phoneticQuery.length >= 4 &&
            (phoneticCand.includes(phoneticQuery) || phoneticQuery.includes(phoneticCand)))
        ) {
          score += 0.68;
        } else {
          const queryTokens = phoneticQuery.split(/\s+/).filter(Boolean);
          const hits = queryTokens.filter((tok) => phoneticCand.includes(tok)).length;
          score += queryTokens.length > 0 ? (hits / queryTokens.length) * 0.58 : 0;
        }

        if (year && candidate.year === year) {
          score += 0.25;
        }

        return { candidate, score };
      })
      .filter((item) => item.score >= 0.45)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((item) => item.candidate);

    return scored;
  }
}

export class HttpMetadataAdapter implements MetadataPort {
  private readonly fallback = new MockMetadataAdapter();
  public lastStatus: 'ok' | 'unconfigured' | 'error' = 'ok';

  async fetchMovieDetails(tmdbId: number): Promise<Partial<TmdbCandidate> | null> {
    if (!tmdbId) return null;
    try {
      const res = await fetch(`/api/tmdb/movie?id=${encodeURIComponent(String(tmdbId))}`, {
        credentials: 'include',
      });
      if (!res.ok) return this.fallback.fetchMovieDetails(tmdbId);
      return (await res.json()) as Partial<TmdbCandidate>;
    } catch {
      return this.fallback.fetchMovieDetails(tmdbId);
    }
  }

  async fetchTvDetails(tmdbId: number): Promise<Partial<TmdbCandidate> | null> {
    if (!tmdbId) return null;
    try {
      const res = await fetch(`/api/tmdb/tv?id=${encodeURIComponent(String(tmdbId))}`, {
        credentials: 'include',
      });
      if (!res.ok) return this.fallback.fetchTvDetails(tmdbId);
      return (await res.json()) as Partial<TmdbCandidate>;
    } catch {
      return this.fallback.fetchTvDetails(tmdbId);
    }
  }

  async fetchTvSeasonDetails(tmdbId: number, seasonNumber: number): Promise<Partial<TmdbCandidate> | null> {
    if (!tmdbId || !seasonNumber) return null;
    try {
      const res = await fetch(
        `/api/tmdb/tv/season?id=${encodeURIComponent(String(tmdbId))}&season=${encodeURIComponent(String(seasonNumber))}`,
        { credentials: 'include' },
      );
      if (!res.ok) return null;
      return (await res.json()) as Partial<TmdbCandidate>;
    } catch {
      return null;
    }
  }

  async searchTitle(title: string, year?: number): Promise<TmdbCandidate[]> {
    const params = new URLSearchParams({ query: title });
    if (year) {
      params.set('year', String(year));
    }
    try {
      const res = await fetch(`/api/tmdb/search?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.status === 429) {
        throw new RateLimitError('TMDB paused requests (429). Wait a moment and retry.');
      }
      if (!res.ok) {
        this.lastStatus = res.status === 503 ? 'unconfigured' : 'error';
        return this.fallback.searchTitle(title, year);
      }
      this.lastStatus = 'ok';
      const body = (await res.json()) as {
        results?: Array<{
          id?: number;
          tmdbId?: number;
          media_type?: string;
          mediaType?: MediaType;
          title?: string;
          name?: string;
          release_date?: string;
          first_air_date?: string;
          year?: number;
          original_language?: string;
          origin_country?: string[];
          genre_ids?: number[];
          poster_path?: string;
          posterPath?: string;
          backdrop_path?: string;
          backdropPath?: string;
          overview?: string;
          synopsis?: string;
        }>;
      };
      const langMap: Record<string, string> = {
        en: 'English',
        te: 'Telugu',
        hi: 'Hindi',
        ta: 'Tamil',
        ml: 'Malayalam',
        kn: 'Kannada',
        ko: 'Korean',
        ja: 'Japanese',
        fr: 'French',
        it: 'Italian',
        no: 'Norwegian',
        cn: 'Cantonese',
        zh: 'Mandarin',
        es: 'Spanish',
        de: 'German',
        ru: 'Russian',
      };
      const genreIdMap: Record<number, string> = {
        16: 'Animation',
        18: 'Drama',
        28: 'Action',
        12: 'Adventure',
        35: 'Comedy',
        80: 'Crime',
        99: 'Documentary',
        14: 'Fantasy',
        36: 'History',
        27: 'Horror',
        9648: 'Mystery',
        10749: 'Romance',
        878: 'Sci-Fi',
        53: 'Thriller',
        10759: 'Action & Adventure',
        10765: 'Sci-Fi & Fantasy',
      };
      const rawResults = (body.results ?? []).filter((item) => item.media_type !== 'person');
      const mapped = rawResults.slice(0, 8).map((item): TmdbCandidate => {
        const langCode = (item.original_language ?? '').trim().toLowerCase();
        const genres = (item.genre_ids ?? [])
          .map((gid) => genreIdMap[gid])
          .filter((g): g is string => Boolean(g));
        const isAnimation = (item.genre_ids ?? []).includes(16);
        const isJapanese = langCode === 'ja' || (item.origin_country ?? []).includes('JP');
        const resolvedMediaType: MediaType = item.mediaType
          ? item.mediaType
          : isAnimation && isJapanese
            ? 'anime'
            : item.media_type === 'tv'
              ? 'tv'
              : 'movie';
        const rawDate = item.release_date ?? item.first_air_date;
        return {
          tmdbId: item.tmdbId ?? item.id ?? 0,
          mediaType: resolvedMediaType,
          originCountry: item.origin_country,
          title: item.title ?? item.name ?? title,
          year:
            item.year ??
            (rawDate && rawDate.length >= 4
              ? Number.parseInt(rawDate.slice(0, 4), 10)
              : undefined),
          genres: genres.length > 0 ? genres : ['Drama'],
          language: langCode ? (langMap[langCode] ?? langCode.toUpperCase()) : undefined,
          posterPath: item.posterPath ?? item.poster_path ?? undefined,
          backdropPath: item.backdropPath ?? item.backdrop_path ?? undefined,
          synopsis: item.synopsis ?? item.overview ?? undefined,
        };
      });
      if (year) {
        mapped.sort((a, b) => {
          const aDiff = a.year ? Math.abs(a.year - year) : 99;
          const bDiff = b.year ? Math.abs(b.year - year) : 99;
          return aDiff - bDiff;
        });
      }
      if (mapped.length < 3) {
        const localHits = await this.fallback.searchTitle(title, year);
        const existingKeys = new Set(mapped.map((m) => `${m.mediaType ?? 'movie'}:${m.tmdbId}`));
        for (const hit of localHits) {
          const key = `${hit.mediaType ?? 'movie'}:${hit.tmdbId}`;
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            mapped.push(hit);
          }
        }
      }
      return mapped.slice(0, 5);
    } catch (err) {
      if (err instanceof RateLimitError) {
        throw err;
      }
      return this.fallback.searchTitle(title, year);
    }
  }
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export type MatchConfidenceStatus = 'matched' | 'ambiguous' | 'missing' | 'rate_limited';

export interface ParsedNoteLine {
  id: string;
  rawLine: string;
  parsedTitle: string;
  parsedYear?: number;
  parsedRating?: number;
  parsedSeason?: number;
  parsedSeasonLabel?: string;
  parsedEpisodeRange?: string;
  parsedEpisodesWatched?: number;
  targetStatus?: 'watched' | 'watchlist';
  watchedDate?: string;
  confidence: number;
  status: MatchConfidenceStatus;
  selectedCandidate?: TmdbCandidate;
  candidates: TmdbCandidate[];
  rewatch?: boolean;
  skipped?: boolean;
}

export function detectNotesSectionHeader(rawLine: string): 'watched' | 'watchlist' | null {
  const trimmed = rawLine.trim().replace(/^#+\s*/, '').replace(/:+$/, '').toLowerCase();
  if (trimmed === 'watchlist' || trimmed === 'to watch' || trimmed === 'watch list') {
    return 'watchlist';
  }
  if (trimmed === 'watched' || trimmed === 'seen' || trimmed === 'completed') {
    return 'watched';
  }
  return null;
}

export function parseNotesLine(rawLine: string): {
  title: string;
  year?: number;
  rating?: number;
  targetStatus?: 'watched' | 'watchlist';
  watchedDate?: string;
  seasonNumber?: number;
  seasonLabel?: string;
  episodeRange?: string;
  episodesWatched?: number;
} {
  let working = rawLine.trim();
  let targetStatus: 'watched' | 'watchlist' | undefined;

  // Support Apple Notes checkboxes before generic bullets
  if (/^(?:[-*•\u2022]\s*)?\[\s\]\s+/.test(working) || /^[☐]\s*/.test(working)) {
    targetStatus = 'watchlist';
    working = working.replace(/^(?:[-*•\u2022]\s*)?\[\s\]\s*/, '').replace(/^[☐]\s*/, '');
  } else if (/^(?:[-*•\u2022]\s*)?\[[xX✓✔]\]\s+/.test(working) || /^[☑✓✔]\s*/.test(working)) {
    targetStatus = 'watched';
    working = working.replace(/^(?:[-*•\u2022]\s*)?\[[xX✓✔]\]\s*/, '').replace(/^[☑✓✔]\s*/, '');
  }

  working = working.replace(/^[-*•\u2022]\s*/, '');
  working = working.replace(/^\d+[.)\]]\s*/, '');

  // Explicit watchlist inline markers: [wl], (wl), [watchlist], (watchlist), #watchlist
  if (/(?:\[(?:wl|watchlist)\]|\((?:wl|watchlist)\)|#watchlist)\b/i.test(working)) {
    targetStatus = 'watchlist';
    working = working
      .replace(/(?:\[(?:wl|watchlist)\]|\((?:wl|watchlist)\)|#watchlist)/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // Optional trailing ISO watch date: @2025-11-04 or 2025-11-04
  let watchedDate: string | undefined;
  const dateMatch = working.match(/(?:\s+@?|\s*[-|]\s*)(20\d{2}-\d{2}-\d{2})\s*$/);
  if (dateMatch) {
    watchedDate = dateMatch[1];
    working = working.slice(0, dateMatch.index).trim();
  }

  let rating: number | undefined;
  const fractionMatch = working.match(/(?:\s+|[-|]\s*)(\d+(?:\.\d+)?)\s*\/\s*(5|10)\s*$/);
  if (fractionMatch) {
    const rawNum = Number.parseFloat(fractionMatch[1]);
    const scale = Number.parseInt(fractionMatch[2], 10);
    if (Number.isFinite(rawNum)) {
      rating = scale === 10 ? Math.min(5, Math.round((rawNum / 2) * 2) / 2) : Math.min(5, rawNum);
    }
    working = working.slice(0, fractionMatch.index).replace(/[-|]\s*$/, '').trim();
  }

  const starMatch = working.match(/\s*([★⭐]+(?:\.5|½)?)\s*$/);
  if (!rating && starMatch) {
    const starsText = starMatch[1];
    const fullCount = (starsText.match(/[★⭐]/g) ?? []).length;
    const hasHalf = starsText.includes('½') || starsText.includes('.5');
    rating = Math.min(5, fullCount + (hasHalf ? 0.5 : 0));
    working = working.slice(0, starMatch.index).replace(/[-|]\s*$/, '').trim();
  }

  let year: number | undefined;
  const parenYear = working.match(/\((\d{4})\)\s*$/);
  if (parenYear) {
    year = Number.parseInt(parenYear[1], 10);
    working = working.slice(0, parenYear.index).trim();
  } else {
    const bareYear = working.match(/(?:\s+|[-|]\s*)(19\d{2}|20\d{2})\s*$/);
    if (bareYear) {
      year = Number.parseInt(bareYear[1], 10);
      working = working.slice(0, bareYear.index).replace(/[-|]\s*$/, '').trim();
    }
  }

  // Extract TV / Anime season or episode markers (preserving movie titles like "Dune: Part Two")
  let seasonNumber: number | undefined;
  let seasonLabel: string | undefined;
  let episodeRange: string | undefined;
  let episodesWatched: number | undefined;

  const epRangeMatch = working.match(
    /(?:\s+|[-|]\s*)Ep(?:s|isodes?)?\.?\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\s*$/i,
  );
  if (epRangeMatch) {
    const startEp = Number.parseInt(epRangeMatch[1], 10);
    const endEp = Number.parseInt(epRangeMatch[2], 10);
    episodeRange = `Ep ${startEp}–${endEp}`;
    if (endEp >= startEp) episodesWatched = endEp - startEp + 1;
    working = working.slice(0, epRangeMatch.index).replace(/[-|]\s*$/, '').trim();
  }

  const completeMatch = working.match(/(?:\s+|[-|]\s*)(?:\(Complete Series\)|Complete Series)\s*$/i);
  if (completeMatch) {
    seasonLabel = 'Complete Series';
    working = working.slice(0, completeMatch.index).replace(/[-|]\s*$/, '').trim();
  } else {
    const seasonMatch = working.match(
      /(?:\s+|[-|]\s*)(?:S0*(\d{1,2})(?:\s*E0*(\d{1,3})\s*[-–]\s*E?0*(\d{1,3}))?|Season\s+(\d{1,2}))\s*$/i,
    );
    if (seasonMatch) {
      const sNum = Number.parseInt(seasonMatch[1] ?? seasonMatch[4], 10);
      if (Number.isFinite(sNum) && sNum > 0) {
        seasonNumber = sNum;
        seasonLabel = `Season ${sNum}`;
      }
      if (seasonMatch[2] && seasonMatch[3]) {
        const startEp = Number.parseInt(seasonMatch[2], 10);
        const endEp = Number.parseInt(seasonMatch[3], 10);
        episodeRange = `Ep ${startEp}–${endEp}`;
        if (endEp >= startEp) episodesWatched = endEp - startEp + 1;
      }
      working = working.slice(0, seasonMatch.index).replace(/[-|]\s*$/, '').trim();
    }
  }

  return {
    title: working.replace(/[-|]\s*$/, '').trim(),
    year,
    rating,
    targetStatus,
    watchedDate,
    ...(seasonNumber !== undefined ? { seasonNumber } : {}),
    ...(seasonLabel !== undefined ? { seasonLabel } : {}),
    ...(episodeRange !== undefined ? { episodeRange } : {}),
    ...(episodesWatched !== undefined ? { episodesWatched } : {}),
  };
}

export function scoreCandidateConfidence(
  parsedTitle: string,
  parsedYear: number | undefined,
  candidate: TmdbCandidate,
): number {
  const a = parsedTitle.trim().toLowerCase();
  const b = candidate.title.trim().toLowerCase();
  const pa = normalizePhoneticText(parsedTitle);
  const pb = normalizePhoneticText(candidate.title);
  if (!a || !b) {
    return 0;
  }

  let score = 0;
  if (a === b || (pa.length >= 4 && pa === pb)) {
    score = 0.85;
  } else if (
    b.includes(a) ||
    a.includes(b) ||
    (pa.length >= 4 && (pb.includes(pa) || pa.includes(pb)))
  ) {
    score = 0.65;
  } else {
    const tokensA = pa.split(/\s+/).filter(Boolean);
    const hits = tokensA.filter((t) => pb.includes(t) || b.includes(t)).length;
    score = tokensA.length > 0 ? (hits / tokensA.length) * 0.55 : 0;
  }

  if (parsedYear && candidate.year) {
    if (parsedYear === candidate.year) {
      score += 0.15;
    } else if (Math.abs(parsedYear - candidate.year) === 1) {
      score += 0.05;
    } else {
      score -= 0.25;
    }
  } else if (!parsedYear && (a === b || (pa.length >= 4 && pa === pb))) {
    score += 0.06;
  }

  return Math.max(0, Math.min(1, Number(score.toFixed(2))));
}

export class NotesImporter {
  private metadata: MetadataPort;

  constructor(metadata: MetadataPort = new MockMetadataAdapter()) {
    this.metadata = metadata;
  }

  async parseAndMatch(rawText: string, existingStore?: LibraryStore): Promise<ParsedNoteLine[]> {
    const lines = rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const results: ParsedNoteLine[] = [];
    let sectionStatus: 'watched' | 'watchlist' = 'watched';

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const section = detectNotesSectionHeader(rawLine);
      if (section) {
        sectionStatus = section;
        continue;
      }
      const parsed = parseNotesLine(rawLine);
      const effectiveStatus = parsed.targetStatus ?? sectionStatus;
      const id = `note-${i + 1}-${parsed.title.slice(0, 12).replace(/\W+/g, '')}`;

      if (!parsed.title) {
        results.push({
          id,
          rawLine,
          parsedTitle: rawLine,
          parsedYear: parsed.year,
          parsedRating: parsed.rating,
          parsedSeason: parsed.seasonNumber,
          parsedSeasonLabel: parsed.seasonLabel,
          parsedEpisodeRange: parsed.episodeRange,
          parsedEpisodesWatched: parsed.episodesWatched,
          targetStatus: effectiveStatus,
          watchedDate: parsed.watchedDate,
          confidence: 0,
          status: 'missing',
          candidates: [],
        });
        continue;
      }

      try {
        const candidates = await this.metadata.searchTitle(parsed.title, parsed.year);
        if (candidates.length === 0) {
          results.push({
            id,
            rawLine,
            parsedTitle: parsed.title,
            parsedYear: parsed.year,
            parsedRating: parsed.rating,
            parsedSeason: parsed.seasonNumber,
            parsedSeasonLabel: parsed.seasonLabel,
            parsedEpisodeRange: parsed.episodeRange,
            parsedEpisodesWatched: parsed.episodesWatched,
            targetStatus: effectiveStatus,
            watchedDate: parsed.watchedDate,
            confidence: 0.2,
            status: 'missing',
            candidates: [],
          });
          continue;
        }

        const top = candidates[0];
        const confidence = scoreCandidateConfidence(parsed.title, parsed.year, top);
        const existing = existingStore
          ? await existingStore.findMatchingFilm(
              top.title,
              top.year,
              top.tmdbId,
              top.mediaType,
              parsed.seasonNumber,
            )
          : undefined;

        results.push({
          id,
          rawLine,
          parsedTitle: parsed.title,
          parsedYear: parsed.year ?? top.year,
          parsedRating: parsed.rating,
          parsedSeason: parsed.seasonNumber,
          parsedSeasonLabel: parsed.seasonLabel,
          parsedEpisodeRange: parsed.episodeRange,
          parsedEpisodesWatched: parsed.episodesWatched,
          targetStatus: effectiveStatus,
          watchedDate: parsed.watchedDate,
          confidence,
          status: confidence >= 0.9 ? 'matched' : 'ambiguous',
          selectedCandidate: confidence >= 0.9 ? top : undefined,
          candidates,
          rewatch: Boolean(existing),
        });
      } catch (err) {
        if (err instanceof RateLimitError) {
          results.push({
            id,
            rawLine,
            parsedTitle: parsed.title,
            parsedYear: parsed.year,
            parsedRating: parsed.rating,
            parsedSeason: parsed.seasonNumber,
            parsedSeasonLabel: parsed.seasonLabel,
            parsedEpisodeRange: parsed.episodeRange,
            parsedEpisodesWatched: parsed.episodesWatched,
            targetStatus: effectiveStatus,
            watchedDate: parsed.watchedDate,
            confidence: 0,
            status: 'rate_limited',
            candidates: [],
          });
        } else {
          results.push({
            id,
            rawLine,
            parsedTitle: parsed.title,
            parsedYear: parsed.year,
            parsedRating: parsed.rating,
            parsedSeason: parsed.seasonNumber,
            parsedSeasonLabel: parsed.seasonLabel,
            parsedEpisodeRange: parsed.episodeRange,
            parsedEpisodesWatched: parsed.episodesWatched,
            targetStatus: effectiveStatus,
            watchedDate: parsed.watchedDate,
            confidence: 0,
            status: 'missing',
            candidates: [],
          });
        }
      }
    }

    return results;
  }

  async commitLines(
    lines: ParsedNoteLine[],
    store: LibraryStore,
  ): Promise<{ added: number; watchlistAdded: number; rewatches: number }> {
    let added = 0;
    let watchlistAdded = 0;
    let rewatches = 0;
    const now = new Date().toISOString();

    const activeLines = lines.filter(
      (line) => !line.skipped && (line.selectedCandidate || line.status === 'missing'),
    );

    // Enrich candidates with full TMDB Movie / TV / Season metadata cleanly in batches
    const detailsCache = new Map<string, Partial<TmdbCandidate>>();
    const uniqueKeys = new Map<
      string,
      { tmdbId: number; mediaType: MediaType; seasonNumber?: number }
    >();
    for (const line of activeLines) {
      const cand = line.selectedCandidate;
      if (!cand?.tmdbId || cand.tmdbId <= 0) continue;
      const mType = cand.mediaType ?? 'movie';
      const ns = mType === 'movie' ? 'movie' : 'tv';
      const key = `${ns}:${cand.tmdbId}:${line.parsedSeason ?? 'series'}`;
      if (!uniqueKeys.has(key)) {
        uniqueKeys.set(key, {
          tmdbId: cand.tmdbId,
          mediaType: mType,
          seasonNumber: mType === 'movie' ? undefined : line.parsedSeason,
        });
      }
    }

    const entries = Array.from(uniqueKeys.entries());
    for (let i = 0; i < entries.length; i += 4) {
      const batch = entries.slice(i, i + 4);
      await Promise.all(
        batch.map(async ([key, req]) => {
          if (req.mediaType === 'movie') {
            const detail = await this.metadata.fetchMovieDetails?.(req.tmdbId);
            if (detail) detailsCache.set(key, detail);
            return;
          }
          const tvDetail = await this.metadata.fetchTvDetails?.(req.tmdbId);
          let combined: Partial<TmdbCandidate> | null = tvDetail ? { ...tvDetail } : null;
          if (req.seasonNumber && this.metadata.fetchTvSeasonDetails) {
            const seasonDetail = await this.metadata.fetchTvSeasonDetails(req.tmdbId, req.seasonNumber);
            if (seasonDetail) {
              combined = {
                ...combined,
                ...seasonDetail,
                posterPath: seasonDetail.posterPath ?? combined?.posterPath,
                synopsis: seasonDetail.synopsis || combined?.synopsis,
              };
            }
          }
          if (combined) detailsCache.set(key, combined);
        }),
      );
    }

    for (const line of activeLines) {
      const candidate = line.selectedCandidate;
      const candType = candidate?.mediaType ?? (line.parsedSeason ? 'tv' : 'movie');
      const ns = candType === 'movie' ? 'movie' : 'tv';
      const cacheKey = candidate?.tmdbId
        ? `${ns}:${candidate.tmdbId}:${line.parsedSeason ?? 'series'}`
        : '';
      const details = cacheKey ? detailsCache.get(cacheKey) : undefined;
      const merged: Partial<TmdbCandidate> = {
        ...candidate,
        ...details,
        genres: details?.genres?.length ? details.genres : candidate?.genres,
        actors: details?.actors?.length ? details.actors : candidate?.actors,
        keywords: details?.keywords ?? candidate?.keywords,
      };

      const baseTitle = merged.title ?? line.parsedTitle.trim();
      if (!baseTitle) {
        continue;
      }
      const effectiveType: MediaType = merged.mediaType ?? candType;
      const seasonSuffix =
        effectiveType !== 'movie' && line.parsedSeason && !new RegExp(`season\\s*${line.parsedSeason}\\b`, 'i').test(baseTitle)
          ? ` · ${line.parsedSeasonLabel ?? `Season ${line.parsedSeason}`}`
          : '';
      const title = `${baseTitle}${seasonSuffix}`;

      const classified = autoClassifyFilm({
        title: baseTitle,
        genres: merged.genres,
        synopsis: merged.synopsis,
        keywords: merged.keywords,
        franchise: merged.franchise,
        devotional: merged.devotional,
      });

      const status = line.targetStatus ?? 'watched';
      const epRuntime = merged.episodeRuntime;
      const epCount = line.parsedEpisodesWatched ?? merged.episodeCount;
      const computedRuntime =
        merged.runtime ??
        (effectiveType !== 'movie' && epRuntime && epCount ? epRuntime * epCount : undefined);

      const result = await store.addFilm({
        tmdbId: candidate?.tmdbId,
        mediaType: effectiveType,
        seasonNumber: line.parsedSeason ?? merged.seasonNumber,
        seasonName: line.parsedSeasonLabel ?? merged.seasonName,
        episodeCount: merged.episodeCount,
        episodeRuntime: merged.episodeRuntime,
        totalSeasons: merged.totalSeasons,
        title,
        year: merged.year ?? line.parsedYear,
        director: merged.director,
        runtime: computedRuntime,
        posterPath: merged.posterPath,
        backdropPath: merged.backdropPath,
        posterDataUrl: merged.posterDataUrl,
        genres: merged.genres,
        language: merged.language,
        actors: merged.actors,
        franchise: classified.franchise,
        devotional: classified.devotional,
        spineColor: merged.spineColor,
        spineInk: merged.spineInk,
        synopsis: merged.synopsis,
        status,
        watch:
          status === 'watched'
            ? {
                watchedAt: line.watchedDate ? `${line.watchedDate}T20:00:00.000Z` : now,
                rating: line.parsedRating,
                format: 'Streaming',
                seasonNumber: line.parsedSeason ?? merged.seasonNumber,
                seasonLabel: line.parsedSeasonLabel ?? merged.seasonName,
                episodesWatched: line.parsedEpisodesWatched ?? merged.episodeCount,
                episodeRange: line.parsedEpisodeRange,
              }
            : undefined,
      });

      if (result.rewatchAdded) {
        rewatches += 1;
      } else if (status === 'watchlist') {
        watchlistAdded += 1;
      } else {
        added += 1;
      }
    }

    return { added, watchlistAdded, rewatches };
  }
}
