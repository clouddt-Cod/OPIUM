import tmdbMetadataRaw from '@/data/tmdbMetadata.json';
import type { Film, FilmList, MediaType, Settings, Watch, WatchFormat } from '@/data/types';

interface TmdbSeedRecord {
  tmdbId: number;
  title: string;
  year?: number;
  director?: string;
  runtime?: number;
  tagline?: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  genres?: string[];
  language?: string;
  actors?: string[];
  franchise?: string;
}

const tmdbMetadata = tmdbMetadataRaw as Record<string, TmdbSeedRecord>;

export interface SeedFilmSpec {
  id: string;
  tmdbId: number;
  mediaType?: MediaType;
  seasonNumber?: number;
  seasonName?: string;
  episodeCount?: number;
  episodeRuntime?: number;
  totalSeasons?: number;
  title: string;
  year: number;
  director: string;
  runtime: number;
  genres: string[];
  language?: string;
  actors?: string[];
  franchise?: string;
  devotional?: boolean;
  spineColor: string;
  spineInk: string;
  accentHex: string;
  bgHex: string;
  motif: 'horizon' | 'aperture' | 'frame' | 'split' | 'monolith' | 'stripes';
  synopsis: string;
  favorite?: boolean;
  status?: 'watched' | 'watchlist';
  createdAt?: string;
  listIds?: string[];
  watches: Array<{
    watchedAt: string;
    rating?: number;
    format: WatchFormat;
    watchedWith?: string;
    privateNote?: string;
  }>;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTitleLines(title: string, maxChars = 15): string[] {
  const words = title.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.slice(0, 4);
}

export function buildEditorialPosterDataUrl(input: {
  title: string;
  year?: number;
  director?: string;
  accentHex?: string;
  bgHex?: string;
  motif?: SeedFilmSpec['motif'];
}): string {
  const bg = input.bgHex ?? '#141312';
  const accent = input.accentHex ?? '#E2A84B';
  const lines = wrapTitleLines(input.title.toUpperCase(), 14);
  const lineHeight = 25;
  const startY = 232 - (lines.length - 1) * 14;
  const titleMarkup = lines
    .map(
      (line, index) =>
        `<text x="28" y="${startY + index * lineHeight}" fill="#F2EDE4" font-family="Georgia, serif" font-size="22">${escapeXml(line)}</text>`,
    )
    .join('');

  const directorLabel = escapeXml((input.director ?? 'Archival Edition').toUpperCase());
  const yearLabel = input.year ? String(input.year) : 'ARCHIVE';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="272" height="408" viewBox="0 0 272 408">
    <rect width="272" height="408" fill="${bg}" />
    <circle cx="136" cy="112" r="52" fill="${accent}" opacity="0.22" />
    <circle cx="136" cy="112" r="20" fill="${accent}" opacity="0.88" />
    <text x="28" y="34" fill="#9C958B" font-family="Georgia, serif" font-size="11">${yearLabel}</text>
    ${titleMarkup}
    <text x="28" y="370" fill="#9C958B" font-family="Georgia, serif" font-size="11">${directorLabel}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'owner',
  heroHeading: 'OPIUM',
  ownerName: 'OPIUM Archive',
  updatedAt: '2025-02-01T10:00:00.000Z',
};

export const SEED_LISTS: FilmList[] = [
  {
    id: 'list-essential-repertory',
    name: 'Essential Rotation',
    description: 'Titles kept within reach for late-night projection.',
    createdAt: '2024-01-10T10:00:00.000Z',
    updatedAt: '2024-01-10T10:00:00.000Z',
    syncSeq: 1,
  },
];

export const SEED_FILM_SPECS: SeedFilmSpec[] = [
  {
    id: 'film-sita-ramam',
    tmdbId: 894803,
    title: 'Sita Ramam',
    year: 2022,
    director: 'Hanu Raghavapudi',
    runtime: 158,
    genres: ['Romance', 'History', 'Drama'],
    spineColor: 'oklch(0.39 0.10 156)',
    spineInk: 'oklch(0.95 0.02 75)',
    accentHex: '#E0AE56',
    bgHex: '#0D261E',
    motif: 'frame',
    synopsis: 'A twenty-year-old letter leads a student across borders to uncover an unforgettable epistolary love story.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2025-03-14T20:15:00.000Z',
        rating: 5,
        format: 'Cinema',
        privateNote: 'Warm Kashmiri winter light and timeless postcards.',
      },
    ],
  },
  {
    id: 'film-grand-budapest-hotel',
    tmdbId: 120467,
    title: 'The Grand Budapest Hotel',
    year: 2014,
    director: 'Wes Anderson',
    runtime: 100,
    genres: ['Comedy', 'Drama'],
    spineColor: 'oklch(0.54 0.14 352)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E8B8A2',
    bgHex: '#2E1622',
    motif: 'stripes',
    synopsis: 'Lobby boy Zero and concierge Gustave H. dodge fortune hunters across an imaginary Alpine republic.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2025-03-10T19:30:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-rrr',
    tmdbId: 579974,
    title: 'RRR',
    year: 2022,
    director: 'S. S. Rajamouli',
    runtime: 187,
    genres: ['Action', 'History', 'Drama'],
    spineColor: 'oklch(0.47 0.16 28)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E8A948',
    bgHex: '#26120D',
    motif: 'horizon',
    synopsis: 'Two mythical revolutionaries forge an explosive brotherhood in 1920s colonial India.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2025-03-06T20:00:00.000Z',
        rating: 5,
        format: 'Cinema',
        privateNote: 'Naatu Naatu shakes the entire room every single time.',
      },
    ],
  },
  {
    id: 'film-interstellar',
    tmdbId: 157336,
    title: 'Interstellar',
    year: 2014,
    director: 'Christopher Nolan',
    runtime: 169,
    genres: ['Science Fiction', 'Adventure', 'Drama'],
    spineColor: 'oklch(0.45 0.09 235)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#D8A85A',
    bgHex: '#111824',
    motif: 'monolith',
    synopsis: 'A former NASA pilot crosses a wormhole near Saturn to search for humanity a new home.',
    favorite: true,
    watches: [
      {
        watchedAt: '2025-03-02T21:15:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
      {
        watchedAt: '2024-07-14T19:00:00.000Z',
        rating: 4.5,
        format: 'Home Media',
        watchedWith: 'Sam',
      },
    ],
  },
  {
    id: 'film-agent-sai-srinivasa-athreya',
    tmdbId: 610482,
    title: 'Agent Sai Srinivasa Athreya',
    year: 2019,
    director: 'Swaroop RSJ',
    runtime: 144,
    genres: ['Mystery', 'Crime', 'Comedy'],
    spineColor: 'oklch(0.58 0.13 78)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#E8BE5A',
    bgHex: '#1F1B12',
    motif: 'aperture',
    synopsis: 'A witty small-town detective in Nellore stumbles into a haunting railway conspiracy.',
    favorite: true,
    watches: [
      {
        watchedAt: '2025-02-26T20:30:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-get-out',
    tmdbId: 419430,
    title: 'Get Out',
    year: 2017,
    director: 'Jordan Peele',
    runtime: 104,
    genres: ['Horror', 'Thriller', 'Mystery'],
    spineColor: 'oklch(0.36 0.08 162)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#8FBFA9',
    bgHex: '#0F1A16',
    motif: 'aperture',
    synopsis: 'A weekend trip to an upstate family estate turns into a razor-sharp psychological nightmare.',
    watches: [
      {
        watchedAt: '2025-02-22T22:00:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-co-kancharapalem',
    tmdbId: 544795,
    title: 'C/o Kancharapalem',
    year: 2018,
    director: 'Venkatesh Maha',
    runtime: 152,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.55 0.12 52)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E09D64',
    bgHex: '#211812',
    motif: 'horizon',
    synopsis: 'Four tender love stories across ages and faiths interweave in a coastal Visakhapatnam neighborhood.',
    favorite: true,
    watches: [
      {
        watchedAt: '2025-02-18T19:00:00.000Z',
        rating: 5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-fantastic-mr-fox',
    tmdbId: 10315,
    title: 'Fantastic Mr. Fox',
    year: 2009,
    director: 'Wes Anderson',
    runtime: 87,
    genres: ['Animation', 'Comedy', 'Adventure'],
    spineColor: 'oklch(0.60 0.15 58)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#ECA344',
    bgHex: '#241910',
    motif: 'stripes',
    synopsis: 'An irrepressible fox plots one last countryside heist against three ruthless valley farmers.',
    favorite: true,
    watches: [
      {
        watchedAt: '2025-02-14T18:30:00.000Z',
        rating: 4.5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-jersey-telugu',
    tmdbId: 592898,
    title: 'Jersey',
    year: 2019,
    director: 'Gowtam Tinnanuri',
    runtime: 160,
    genres: ['Drama'],
    spineColor: 'oklch(0.42 0.11 155)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#7BC49B',
    bgHex: '#102119',
    motif: 'frame',
    synopsis: 'A gifted thirty-six-year-old cricketer returns to the pitch to buy his son an Indian jersey.',
    watches: [
      {
        watchedAt: '2025-02-10T20:00:00.000Z',
        rating: 5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-everything-everywhere',
    tmdbId: 545611,
    title: 'Everything Everywhere All at Once',
    year: 2022,
    director: 'Daniel Scheinert',
    runtime: 140,
    genres: ['Action', 'Science Fiction', 'Adventure'],
    spineColor: 'oklch(0.44 0.13 280)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#D8A25E',
    bgHex: '#1A1624',
    motif: 'split',
    synopsis: 'A laundromat owner leaps across parallel lives to mend her family and save the multiverse.',
    watches: [
      {
        watchedAt: '2025-02-05T21:00:00.000Z',
        rating: 4.5,
        format: 'Cinema',
      },
    ],
  },
  {
    id: 'film-eega',
    tmdbId: 148265,
    title: 'Eega',
    year: 2012,
    director: 'S. S. Rajamouli',
    runtime: 145,
    genres: ['Fantasy', 'Comedy', 'Action'],
    spineColor: 'oklch(0.50 0.13 165)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#74D2AF',
    bgHex: '#0F221C',
    motif: 'aperture',
    synopsis: 'Murdered by a ruthless tycoon, a lovestruck man returns reincarnated as a housefly to protect Bindhu.',
    status: 'watchlist',
    createdAt: '2025-03-11T12:00:00.000Z',
    watches: [],
  },
  {
    id: 'film-spider-verse',
    tmdbId: 324857,
    title: 'Spider-Man: Into the Spider-Verse',
    year: 2018,
    director: 'Bob Persichetti',
    runtime: 117,
    genres: ['Animation', 'Action', 'Science Fiction'],
    spineColor: 'oklch(0.48 0.17 24)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E45746',
    bgHex: '#211116',
    motif: 'stripes',
    synopsis: 'Brooklyn teen Miles Morales teams up with Spider-heroes across dimensions to stop a collider crisis.',
    status: 'watchlist',
    createdAt: '2025-03-08T12:00:00.000Z',
    watches: [],
  },
  {
    id: 'film-in-the-mood-for-love',
    tmdbId: 843,
    title: 'In the Mood for Love',
    year: 2000,
    director: 'Wong Kar-wai',
    runtime: 98,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.46 0.16 22)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#D85A43',
    bgHex: '#251012',
    motif: 'stripes',
    synopsis: 'Two neighbors in 1962 Hong Kong suspect their spouses of infidelity and keep an unspoken distance.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2025-01-18T20:15:00.000Z',
        rating: 5,
        format: 'Cinema',
        watchedWith: 'Maya',
        privateNote: 'Watched in silence while snow fell outside.',
      },
      {
        watchedAt: '2023-11-04T21:00:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-past-lives',
    tmdbId: 666277,
    title: 'Past Lives',
    year: 2023,
    director: 'Celine Song',
    runtime: 106,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.50 0.10 235)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#6EA3D2',
    bgHex: '#131A24',
    motif: 'split',
    synopsis: 'Childhood friends Nora and Hae Sung reunite in New York after two decades apart.',
    favorite: true,
    watches: [
      {
        watchedAt: '2025-01-09T19:30:00.000Z',
        rating: 5,
        format: 'Cinema',
        watchedWith: 'Sam',
        privateNote: 'That final two-block walk back felt endless.',
      },
    ],
  },
  {
    id: 'film-anatomy-of-a-fall',
    tmdbId: 915935,
    title: 'Anatomy of a Fall',
    year: 2023,
    director: 'Justine Triet',
    runtime: 151,
    genres: ['Drama', 'Thriller'],
    spineColor: 'oklch(0.56 0.06 245)',
    spineInk: 'oklch(0.96 0.008 75)',
    accentHex: '#9EB3C8',
    bgHex: '#191D24',
    motif: 'monolith',
    synopsis: 'A novelist stands trial in the French Alps after her husband falls to his death outside their chalet.',
    watches: [
      {
        watchedAt: '2024-12-21T18:45:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-la-chimera',
    tmdbId: 0,
    title: 'La Chimera',
    year: 2023,
    director: 'Alice Rohrwacher',
    runtime: 131,
    genres: ['Drama', 'Fantasy'],
    spineColor: 'oklch(0.62 0.13 68)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#E0AA53',
    bgHex: '#211B13',
    motif: 'horizon',
    synopsis: 'An English archaeologist with a gift for finding buried Etruscan tombs drifts across 1980s Tuscany.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-12-08T20:00:00.000Z',
        rating: 5,
        format: 'Festival',
        watchedWith: 'Elena',
      },
    ],
  },
  {
    id: 'film-perfect-days',
    tmdbId: 976893,
    title: 'Perfect Days',
    year: 2023,
    director: 'Wim Wenders',
    runtime: 124,
    genres: ['Drama'],
    spineColor: 'oklch(0.58 0.11 142)',
    spineInk: 'oklch(0.15 0.02 140)',
    accentHex: '#84B87C',
    bgHex: '#151F17',
    motif: 'aperture',
    synopsis: 'Hirayama moves through Tokyo tending public parks, cassette tapes, paperbacks, and afternoon light through trees.',
    favorite: true,
    watches: [
      {
        watchedAt: '2024-11-26T17:15:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-parasite',
    tmdbId: 496243,
    title: 'Parasite',
    year: 2019,
    director: 'Bong Joon-ho',
    runtime: 132,
    genres: ['Thriller', 'Drama'],
    spineColor: 'oklch(0.42 0.08 155)',
    spineInk: 'oklch(0.95 0.008 75)',
    accentHex: '#68A889',
    bgHex: '#111A16',
    motif: 'frame',
    synopsis: 'The Kim family infiltrates a wealthy Seoul household one job at a time.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-11-11T21:30:00.000Z',
        rating: 5,
        format: 'Home Media',
        watchedWith: 'Maya & Leo',
      },
      {
        watchedAt: '2020-02-08T19:00:00.000Z',
        rating: 5,
        format: 'Cinema',
      },
    ],
  },
  {
    id: 'film-portrait-of-a-lady-on-fire',
    tmdbId: 531428,
    title: 'Portrait of a Lady on Fire',
    year: 2019,
    director: 'Celine Sciamma',
    runtime: 122,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.52 0.16 32)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#E0714F',
    bgHex: '#241411',
    motif: 'horizon',
    synopsis: 'On an isolated island in Brittany, a painter is commissioned to finish a wedding portrait in secret.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-10-29T20:40:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-2001-a-space-odyssey',
    tmdbId: 62,
    title: '2001: A Space Odyssey',
    year: 1968,
    director: 'Stanley Kubrick',
    runtime: 149,
    genres: ['Sci-Fi', 'Mystery'],
    spineColor: 'oklch(0.38 0.03 260)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#D99B4E',
    bgHex: '#101218',
    motif: 'monolith',
    synopsis: 'An enigmatic black monolith guides humanity from dawn to deep orbit beyond Jupiter.',
    favorite: true,
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-10-12T19:00:00.000Z',
        rating: 5,
        format: 'Home Media',
        privateNote: 'Watched late at night with the lights completely off.',
      },
    ],
  },
  {
    id: 'film-vertigo',
    tmdbId: 426,
    title: 'Vertigo',
    year: 1958,
    director: 'Alfred Hitchcock',
    runtime: 128,
    genres: ['Mystery', 'Thriller'],
    spineColor: 'oklch(0.55 0.17 28)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E66346',
    bgHex: '#25110E',
    motif: 'aperture',
    synopsis: 'A retired San Francisco detective becomes obsessed with a woman he was hired to tail.',
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-09-22T18:15:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-chungking-express',
    tmdbId: 11104,
    title: 'Chungking Express',
    year: 1994,
    director: 'Wong Kar-wai',
    runtime: 102,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.64 0.15 88)',
    spineInk: 'oklch(0.16 0.02 80)',
    accentHex: '#DBB746',
    bgHex: '#221E11',
    motif: 'stripes',
    synopsis: 'Two lovesick Hong Kong police officers cross paths with restless strangers near Midnight Express.',
    watches: [
      {
        watchedAt: '2024-09-05T22:00:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-aftersun',
    tmdbId: 965150,
    title: 'Aftersun',
    year: 2022,
    director: 'Charlotte Wells',
    runtime: 102,
    genres: ['Drama'],
    spineColor: 'oklch(0.58 0.12 200)',
    spineInk: 'oklch(0.15 0.02 200)',
    accentHex: '#6EBCC4',
    bgHex: '#131E21',
    motif: 'horizon',
    synopsis: 'Twenty years later, Sophie replays camcorder tapes of a late-nineties Turkish holiday with her father.',
    favorite: true,
    watches: [
      {
        watchedAt: '2024-08-19T21:10:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-drive-my-car',
    tmdbId: 758866,
    title: 'Drive My Car',
    year: 2021,
    director: 'Ryusuke Hamaguchi',
    runtime: 179,
    genres: ['Drama'],
    spineColor: 'oklch(0.48 0.15 24)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#D95843',
    bgHex: '#221110',
    motif: 'frame',
    synopsis: 'A stage actor travels to Hiroshima to direct Uncle Vanya and bonds with his young chauffeur.',
    watches: [
      {
        watchedAt: '2024-08-03T16:30:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-moonlight',
    tmdbId: 376867,
    title: 'Moonlight',
    year: 2016,
    director: 'Barry Jenkins',
    runtime: 111,
    genres: ['Drama'],
    spineColor: 'oklch(0.49 0.14 265)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#7A96E3',
    bgHex: '#121526',
    motif: 'split',
    synopsis: 'Three chapters trace Chiron from childhood in Miami to quiet self-discovery as an adult.',
    favorite: true,
    watches: [
      {
        watchedAt: '2024-06-28T20:00:00.000Z',
        rating: 5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-paris-texas',
    tmdbId: 655,
    title: 'Paris, Texas',
    year: 1984,
    director: 'Wim Wenders',
    runtime: 145,
    genres: ['Drama'],
    spineColor: 'oklch(0.53 0.14 150)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#D9644A',
    bgHex: '#121F18',
    motif: 'horizon',
    synopsis: 'After four silent years in the desert, Travis walks out of Terlingua to reconnect with his young son.',
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-06-11T19:30:00.000Z',
        rating: 5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-the-godfather-part-ii',
    tmdbId: 240,
    title: 'The Godfather Part II',
    year: 1974,
    director: 'Francis Ford Coppola',
    runtime: 202,
    genres: ['Crime', 'Drama'],
    spineColor: 'oklch(0.44 0.09 55)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#C9965B',
    bgHex: '#1C1611',
    motif: 'monolith',
    synopsis: 'Parallel timelines follow young Vito Corleone in New York and Michael tightening his hold on Lake Tahoe.',
    watches: [
      {
        watchedAt: '2024-05-19T17:00:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-tampopo',
    tmdbId: 0,
    title: 'Tampopo',
    year: 1985,
    director: 'Juzo Itami',
    runtime: 114,
    genres: ['Comedy', 'Drama'],
    spineColor: 'oklch(0.68 0.15 78)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#E8B84E',
    bgHex: '#231D11',
    motif: 'aperture',
    synopsis: 'Two truck drivers help a struggling ramen shop owner craft the finest bowl of noodles in Tokyo.',
    watches: [
      {
        watchedAt: '2024-05-02T20:15:00.000Z',
        rating: 4.5,
        format: 'Streaming',
        watchedWith: 'Maya',
      },
    ],
  },
  {
    id: 'film-goodfellas',
    tmdbId: 769,
    title: 'GoodFellas',
    year: 1990,
    director: 'Martin Scorsese',
    runtime: 145,
    genres: ['Crime', 'Drama'],
    spineColor: 'oklch(0.44 0.16 20)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#DF5A4B',
    bgHex: '#221011',
    motif: 'stripes',
    synopsis: 'Henry Hill narrates three decades rising and unraveling inside the Lucchese crew.',
    watches: [
      {
        watchedAt: '2024-04-14T21:00:00.000Z',
        rating: 4.5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-lady-bird',
    tmdbId: 391713,
    title: 'Lady Bird',
    year: 2017,
    director: 'Greta Gerwig',
    runtime: 94,
    genres: ['Comedy', 'Drama'],
    spineColor: 'oklch(0.62 0.12 45)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#E2986B',
    bgHex: '#231914',
    motif: 'frame',
    synopsis: 'Christine McPherson navigates senior year in Sacramento while sparing with her pragmatic mother.',
    watches: [
      {
        watchedAt: '2024-03-27T19:45:00.000Z',
        rating: 4,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-seven-samurai',
    tmdbId: 346,
    title: 'Seven Samurai',
    year: 1954,
    director: 'Akira Kurosawa',
    runtime: 207,
    genres: ['Action', 'Drama'],
    spineColor: 'oklch(0.41 0.02 75)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#C8C1B4',
    bgHex: '#18181A',
    motif: 'stripes',
    synopsis: 'A mountain farming village hires seven masterless samurai to defend its harvest against bandits.',
    listIds: ['list-essential-repertory'],
    watches: [
      {
        watchedAt: '2024-03-08T18:00:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-memories-of-murder',
    tmdbId: 11423,
    title: 'Memories of Murder',
    year: 2003,
    director: 'Bong Joon-ho',
    runtime: 131,
    genres: ['Crime', 'Mystery'],
    spineColor: 'oklch(0.47 0.09 98)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#B8AD65',
    bgHex: '#1B1A12',
    motif: 'horizon',
    synopsis: 'Two provincial detectives and a Seoul specialist investigate a string of rural murders in 1986.',
    watches: [
      {
        watchedAt: '2024-02-17T21:15:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-the-worst-person-in-the-world',
    tmdbId: 660120,
    title: 'The Worst Person in the World',
    year: 2021,
    director: 'Joachim Trier',
    runtime: 128,
    genres: ['Drama', 'Romance'],
    spineColor: 'oklch(0.56 0.13 350)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#D87AA2',
    bgHex: '#21141B',
    motif: 'split',
    synopsis: 'Julie pivots through careers, relationships, and Oslo summers across twelve chapters and an epilogue.',
    watches: [
      {
        watchedAt: '2024-01-23T20:00:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-annamayya',
    tmdbId: 80798,
    title: 'Annamayya',
    year: 1997,
    director: 'K. Raghavendra Rao',
    runtime: 150,
    genres: ['Drama', 'History', 'Music'],
    language: 'Telugu',
    actors: ['Nagarjuna Akkineni', 'Ramya Krishnan', 'Kasturi Shankar', 'Suman'],
    devotional: true,
    spineColor: 'oklch(0.56 0.14 68)',
    spineInk: 'oklch(0.16 0.02 60)',
    accentHex: '#E0AC48',
    bgHex: '#251B0E',
    motif: 'aperture',
    synopsis: 'Chronicles the spiritual awakening of 15th-century saint-poet Tallapaka Annamacharya, whose devotional compositions praising Lord Venkateswara echoed across Tirumala.',
    watches: [
      {
        watchedAt: '2024-01-12T19:30:00.000Z',
        rating: 5,
        format: 'Home Media',
      },
    ],
  },
  {
    id: 'film-sri-ramadasu',
    tmdbId: 63434,
    title: 'Sri Ramadasu',
    year: 2006,
    director: 'K. Raghavendra Rao',
    runtime: 150,
    genres: ['Drama', 'History', 'Music'],
    language: 'Telugu',
    actors: ['Nagarjuna Akkineni', 'Sneha', 'Suman', 'Archana'],
    devotional: true,
    spineColor: 'oklch(0.49 0.14 38)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#DF8B49',
    bgHex: '#26160F',
    motif: 'frame',
    synopsis: 'A devoted musician and saint sacrifices worldly comforts to construct a historic temple for Lord Rama in Bhadrachalam, enduring trials with unwavering bhakti.',
    watches: [
      {
        watchedAt: '2024-01-05T19:00:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-sarvam-shakthi-mayam-s1',
    tmdbId: 228318,
    mediaType: 'tv',
    seasonNumber: 1,
    seasonName: 'Season 1',
    episodeCount: 10,
    episodeRuntime: 30,
    totalSeasons: 1,
    title: 'Sarvam Shakthi Mayam (Season 1)',
    year: 2023,
    director: 'BVS Ravi',
    runtime: 300,
    genres: ['Drama'],
    language: 'Telugu',
    actors: ['Sanjay Suri', 'Priyamani', 'Samir Soni', 'Ashlesha Thakur'],
    devotional: true,
    spineColor: 'oklch(0.52 0.14 42)',
    spineInk: 'oklch(0.96 0.01 75)',
    accentHex: '#E09A48',
    bgHex: '#26180F',
    motif: 'aperture',
    synopsis: 'The personal journey of an atheist writer and a dysfunctional family as they embark on a pilgrimage to visit all 18 Maha Shakti Peethas.',
    watches: [
      {
        watchedAt: '2024-01-02T19:00:00.000Z',
        rating: 4.5,
        format: 'Streaming',
      },
    ],
  },
  {
    id: 'film-beau-travail',
    tmdbId: 14626,
    title: 'Beau Travail',
    year: 1999,
    director: 'Claire Denis',
    runtime: 92,
    genres: ['Drama'],
    spineColor: 'oklch(0.53 0.11 215)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#63A8CC',
    bgHex: '#121B22',
    motif: 'monolith',
    synopsis: 'Former Foreign Legion sergeant Galoup recalls envy and discipline under the Djibouti sun.',
    status: 'watchlist',
    watches: [],
  },
  {
    id: 'film-stalker',
    tmdbId: 1398,
    title: 'Stalker',
    year: 1979,
    director: 'Andrei Tarkovsky',
    runtime: 162,
    genres: ['Sci-Fi', 'Drama'],
    spineColor: 'oklch(0.45 0.08 115)',
    spineInk: 'oklch(0.95 0.01 75)',
    accentHex: '#92A86E',
    bgHex: '#161A13',
    motif: 'frame',
    synopsis: 'A guide leads a Writer and a Professor into the overgrown Zone toward a room that grants secret wishes.',
    status: 'watchlist',
    watches: [],
  },
];

export function buildSeedRecords(): {
  settings: Settings;
  lists: FilmList[];
  films: Film[];
  watches: Watch[];
} {
  const films: Film[] = [];
  const watches: Watch[] = [];
  let seq = 10;

  for (const spec of SEED_FILM_SPECS) {
    seq += 1;
    const tmdb = tmdbMetadata[String(spec.tmdbId)];
    const status = spec.status ?? (spec.watches.length > 0 ? 'watched' : 'watchlist');
    const createdAt = spec.createdAt ?? spec.watches[spec.watches.length - 1]?.watchedAt ?? '2025-01-02T12:00:00.000Z';
    const updatedAt = spec.watches[0]?.watchedAt ?? createdAt;

    films.push({
      id: spec.id,
      tmdbId: spec.tmdbId,
      mediaType: spec.mediaType ?? 'movie',
      seasonNumber: spec.seasonNumber,
      seasonName: spec.seasonName,
      episodeCount: spec.episodeCount,
      episodeRuntime: spec.episodeRuntime,
      totalSeasons: spec.totalSeasons,
      title: spec.seasonName && tmdb?.title ? `${tmdb.title} (${spec.seasonName})` : (tmdb?.title ?? spec.title),
      year: tmdb?.year ?? spec.year,
      director: tmdb?.director ?? spec.director,
      runtime: tmdb?.runtime ?? spec.runtime,
      posterPath: tmdb?.posterPath,
      backdropPath: tmdb?.backdropPath,
      tagline: tmdb?.tagline,
      posterDataUrl: buildEditorialPosterDataUrl({
        title: tmdb?.title ?? spec.title,
        year: tmdb?.year ?? spec.year,
        director: tmdb?.director ?? spec.director,
        accentHex: spec.accentHex,
        bgHex: spec.bgHex,
      }),
      genres: tmdb?.genres && tmdb.genres.length > 0 ? tmdb.genres : spec.genres,
      language: tmdb?.language ?? spec.language,
      actors: tmdb?.actors ?? spec.actors,
      franchise: tmdb?.franchise ?? spec.franchise,
      devotional: Boolean(spec.devotional),
      spineColor: spec.spineColor,
      spineInk: spec.spineInk,
      paletteExtracted: !tmdb?.posterPath,
      status,
      favorite: Boolean(spec.favorite),
      listIds: spec.listIds ?? [],
      synopsis: tmdb?.overview ?? spec.synopsis,
      createdAt,
      updatedAt,
      syncSeq: seq,
    });

    spec.watches.forEach((watchItem, idx) => {
      seq += 1;
      watches.push({
        id: `watch-${spec.id}-${idx + 1}`,
        filmId: spec.id,
        watchedAt: watchItem.watchedAt,
        rating: watchItem.rating,
        format: watchItem.format,
        watchedWith: watchItem.watchedWith,
        privateNote: watchItem.privateNote,
        rewatch: idx < spec.watches.length - 1,
        createdAt: watchItem.watchedAt,
        updatedAt: watchItem.watchedAt,
        syncSeq: seq,
      });
    });
  }

  return {
    settings: DEFAULT_SETTINGS,
    lists: SEED_LISTS,
    films,
    watches,
  };
}
