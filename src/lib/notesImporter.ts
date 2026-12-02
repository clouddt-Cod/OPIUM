import { buildEditorialPosterDataUrl, SEED_FILM_SPECS } from '@/data/mockFilms';
import type { LibraryStore } from '@/data/libraryStore';

export interface TmdbCandidate {
  tmdbId: number;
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
}

const MCU_PATTERN =
  /\b(marvel cinematic universe|mcu|avengers|iron man|captain america|thor|guardians of the galaxy|doctor strange|black panther|ant-man|spider-man: homecoming|spider-man: far from home|spider-man: no way home|eternals|shang-chi)\b/i;
const DARK_KNIGHT_PATTERN = /\b(batman begins|the dark knight|the dark knight rises)\b/i;
const DC_PATTERN =
  /\b(dc extended universe|dceu|dc studios|dc comics|justice league|man of steel|aquaman|wonder woman|shazam|black adam|the flash|the batman|suicide squad)\b/i;
const MATRIX_PATTERN = /\b(the matrix|the matrix reloaded|the matrix revolutions|the matrix resurrections)\b/i;
const DEVOTIONAL_PATTERN =
  /\b(devotional|bhakti|pilgrimage|spiritual|mythology|saint|gospel|messiah|miracle|krishna|rama|ramayana|mahabharata|shiva|hanuman|venkateswara|annamayya|kannappa|ramadasu|shirdi sai|om namo|karthikeya|kantara)\b/i;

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

  const devotional = Boolean(input.devotional) || DEVOTIONAL_PATTERN.test(combined);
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
    title: 'Spirited Away',
    year: 2001,
    director: 'Hayao Miyazaki',
    runtime: 125,
    genres: ['Animation', 'Fantasy'],
    synopsis: 'A young girl enters a spirit bathhouse to rescue her parents.',
    spineColor: 'oklch(0.56 0.14 25)',
    spineInk: 'oklch(0.95 0.01 75)',
  },
  {
    tmdbId: 372058,
    title: 'Your Name.',
    year: 2016,
    director: 'Makoto Shinkai',
    runtime: 106,
    genres: ['Animation', 'Romance'],
    synopsis: 'Two teenagers discover they intermittently swap bodies across Japan.',
    spineColor: 'oklch(0.55 0.14 255)',
    spineInk: 'oklch(0.95 0.01 75)',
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

function buildLocalCatalog(): TmdbCandidate[] {
  const fromSeed: TmdbCandidate[] = SEED_FILM_SPECS.map((spec) => ({
    tmdbId: spec.tmdbId,
    title: spec.title,
    year: spec.year,
    director: spec.director,
    runtime: spec.runtime,
    genres: spec.genres,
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
  }));

  return [...fromSeed, ...SUPPLEMENTAL_CATALOG];
}

export class MockMetadataAdapter implements MetadataPort {
  private readonly catalog = buildLocalCatalog();

  async searchTitle(title: string, year?: number): Promise<TmdbCandidate[]> {
    const query = title.trim().toLowerCase();
    if (!query) {
      return [];
    }

    const scored = this.catalog
      .map((candidate) => {
        const candidateTitle = candidate.title.toLowerCase();
        let score = 0;
        if (candidateTitle === query) {
          score += 1;
        } else if (candidateTitle.includes(query) || query.includes(candidateTitle)) {
          score += 0.65;
        } else {
          const queryTokens = query.split(/\s+/).filter(Boolean);
          const hits = queryTokens.filter((tok) => candidateTitle.includes(tok)).length;
          score += queryTokens.length > 0 ? (hits / queryTokens.length) * 0.55 : 0;
        }

        if (year && candidate.year === year) {
          score += 0.25;
        }

        return { candidate, score };
      })
      .filter((item) => item.score >= 0.45)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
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
          title?: string;
          release_date?: string;
          year?: number;
          original_language?: string;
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
      const rawResults = body.results ?? [];
      return rawResults.slice(0, 5).map((item) => {
        const langCode = (item.original_language ?? '').trim().toLowerCase();
        return {
          tmdbId: item.tmdbId ?? item.id ?? 0,
          title: item.title ?? title,
          year:
            item.year ??
            (item.release_date && item.release_date.length >= 4
              ? Number.parseInt(item.release_date.slice(0, 4), 10)
              : undefined),
          genres: ['Drama'],
          language: langCode ? (langMap[langCode] ?? langCode.toUpperCase()) : undefined,
          posterPath: item.posterPath ?? item.poster_path ?? undefined,
          backdropPath: item.backdropPath ?? item.backdrop_path ?? undefined,
          synopsis: item.synopsis ?? item.overview ?? undefined,
        };
      });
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

  return {
    title: working.replace(/[-|]\s*$/, '').trim(),
    year,
    rating,
    targetStatus,
    watchedDate,
  };
}

export function scoreCandidateConfidence(
  parsedTitle: string,
  parsedYear: number | undefined,
  candidate: TmdbCandidate,
): number {
  const a = parsedTitle.trim().toLowerCase();
  const b = candidate.title.trim().toLowerCase();
  if (!a || !b) {
    return 0;
  }

  let score = 0;
  if (a === b) {
    score = 0.85;
  } else if (b.includes(a) || a.includes(b)) {
    score = 0.65;
  } else {
    const tokensA = a.split(/\s+/);
    const hits = tokensA.filter((t) => b.includes(t)).length;
    score = (hits / tokensA.length) * 0.55;
  }

  if (parsedYear && candidate.year) {
    if (parsedYear === candidate.year) {
      score += 0.15;
    } else if (Math.abs(parsedYear - candidate.year) === 1) {
      score += 0.05;
    } else {
      score -= 0.25;
    }
  } else if (!parsedYear && a === b) {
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
          ? await existingStore.findMatchingFilm(top.title, top.year, top.tmdbId)
          : undefined;

        results.push({
          id,
          rawLine,
          parsedTitle: parsed.title,
          parsedYear: parsed.year ?? top.year,
          parsedRating: parsed.rating,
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

    // Enrich candidates with full TMDB metadata (director, runtime, actors, franchise, devotional)
    const detailsCache = new Map<number, Partial<TmdbCandidate>>();
    if (this.metadata.fetchMovieDetails) {
      const uniqueIds = Array.from(
        new Set(
          activeLines
            .map((line) => line.selectedCandidate?.tmdbId)
            .filter((id): id is number => Boolean(id && id > 0)),
        ),
      );
      for (let i = 0; i < uniqueIds.length; i += 4) {
        const batch = uniqueIds.slice(i, i + 4);
        await Promise.all(
          batch.map(async (tmdbId) => {
            const detail = await this.metadata.fetchMovieDetails?.(tmdbId);
            if (detail) {
              detailsCache.set(tmdbId, detail);
            }
          }),
        );
      }
    }

    for (const line of activeLines) {
      const candidate = line.selectedCandidate;
      const details = candidate?.tmdbId ? detailsCache.get(candidate.tmdbId) : undefined;
      const merged: Partial<TmdbCandidate> = {
        ...candidate,
        ...details,
        genres: details?.genres?.length ? details.genres : candidate?.genres,
        actors: details?.actors?.length ? details.actors : candidate?.actors,
        keywords: details?.keywords ?? candidate?.keywords,
      };

      const title = merged.title ?? line.parsedTitle.trim();
      if (!title) {
        continue;
      }

      const classified = autoClassifyFilm({
        title,
        genres: merged.genres,
        synopsis: merged.synopsis,
        keywords: merged.keywords,
        franchise: merged.franchise,
        devotional: merged.devotional,
      });

      const status = line.targetStatus ?? 'watched';
      const result = await store.addFilm({
        tmdbId: candidate?.tmdbId,
        title,
        year: merged.year ?? line.parsedYear,
        director: merged.director,
        runtime: merged.runtime,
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
