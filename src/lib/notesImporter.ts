import { buildEditorialPosterDataUrl, SEED_FILM_SPECS } from '@/data/mockFilms';
import type { LibraryStore } from '@/data/libraryStore';

export interface TmdbCandidate {
  tmdbId: number;
  title: string;
  year?: number;
  director?: string;
  runtime?: number;
  genres: string[];
  posterPath?: string;
  backdropPath?: string;
  posterDataUrl?: string;
  synopsis?: string;
  spineColor?: string;
  spineInk?: string;
}

export interface MetadataPort {
  searchTitle(title: string, year?: number): Promise<TmdbCandidate[]>;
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
          poster_path?: string;
          posterPath?: string;
          backdrop_path?: string;
          backdropPath?: string;
          overview?: string;
          synopsis?: string;
        }>;
      };
      const rawResults = body.results ?? [];
      return rawResults.slice(0, 5).map((item) => ({
        tmdbId: item.tmdbId ?? item.id ?? 0,
        title: item.title ?? title,
        year:
          item.year ??
          (item.release_date && item.release_date.length >= 4
            ? Number.parseInt(item.release_date.slice(0, 4), 10)
            : undefined),
        genres: ['Drama'],
        posterPath: item.posterPath ?? item.poster_path ?? undefined,
        backdropPath: item.backdropPath ?? item.backdrop_path ?? undefined,
        synopsis: item.synopsis ?? item.overview ?? undefined,
      }));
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
  confidence: number;
  status: MatchConfidenceStatus;
  selectedCandidate?: TmdbCandidate;
  candidates: TmdbCandidate[];
  rewatch?: boolean;
  skipped?: boolean;
}

export function parseNotesLine(rawLine: string): {
  title: string;
  year?: number;
  rating?: number;
} {
  let working = rawLine.trim();
  working = working.replace(/^[-*•\u2022]\s*/, '');
  working = working.replace(/^\d+[.)\]]\s*/, '');

  let rating: number | undefined;
  const fractionMatch = working.match(/(?:\s+|-\s*)(\d+(?:\.\d+)?)\s*\/\s*(5|10)\s*$/);
  if (fractionMatch) {
    const rawNum = Number.parseFloat(fractionMatch[1]);
    const scale = Number.parseInt(fractionMatch[2], 10);
    if (Number.isFinite(rawNum)) {
      rating = scale === 10 ? Math.min(5, Math.round((rawNum / 2) * 2) / 2) : Math.min(5, rawNum);
    }
    working = working.slice(0, fractionMatch.index).trim();
  }

  const starMatch = working.match(/\s*(★+(?:\.5|½)?)\s*$/);
  if (!rating && starMatch) {
    const starsText = starMatch[1];
    const fullCount = (starsText.match(/★/g) ?? []).length;
    const hasHalf = starsText.includes('½') || starsText.includes('.5');
    rating = Math.min(5, fullCount + (hasHalf ? 0.5 : 0));
    working = working.slice(0, starMatch.index).trim();
  }

  let year: number | undefined;
  const parenYear = working.match(/\((\d{4})\)\s*$/);
  if (parenYear) {
    year = Number.parseInt(parenYear[1], 10);
    working = working.slice(0, parenYear.index).trim();
  } else {
    const bareYear = working.match(/\s+(19\d{2}|20\d{2})\s*$/);
    if (bareYear) {
      year = Number.parseInt(bareYear[1], 10);
      working = working.slice(0, bareYear.index).trim();
    }
  }

  return {
    title: working.trim(),
    year,
    rating,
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

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const parsed = parseNotesLine(rawLine);
      const id = `note-${i + 1}-${parsed.title.slice(0, 12).replace(/\W+/g, '')}`;

      if (!parsed.title) {
        results.push({
          id,
          rawLine,
          parsedTitle: rawLine,
          parsedYear: parsed.year,
          parsedRating: parsed.rating,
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
  ): Promise<{ added: number; rewatches: number }> {
    let added = 0;
    let rewatches = 0;
    const now = new Date().toISOString();

    for (const line of lines) {
      if (line.skipped) {
        continue;
      }

      const candidate = line.selectedCandidate;
      if (!candidate && line.status !== 'missing') {
        continue;
      }

      const title = candidate?.title ?? line.parsedTitle.trim();
      if (!title) {
        continue;
      }

      const result = await store.addFilm({
        tmdbId: candidate?.tmdbId,
        title,
        year: candidate?.year ?? line.parsedYear,
        director: candidate?.director,
        runtime: candidate?.runtime,
        posterPath: candidate?.posterPath,
        backdropPath: candidate?.backdropPath,
        posterDataUrl: candidate?.posterDataUrl,
        genres: candidate?.genres,
        spineColor: candidate?.spineColor,
        spineInk: candidate?.spineInk,
        synopsis: candidate?.synopsis,
        status: 'watched',
        watch: {
          watchedAt: now,
          rating: line.parsedRating,
          format: 'Streaming',
        },
      });

      if (result.rewatchAdded) {
        rewatches += 1;
      } else {
        added += 1;
      }
    }

    return { added, rewatches };
  }
}
