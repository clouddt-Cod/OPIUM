import { DEFAULT_SETTINGS } from '@/data/mockFilms';
import type { Film, FilmList, LibraryBackupPayload, Settings, Watch } from '@/data/types';

export function serializeLibraryBackup(data: {
  settings: Settings;
  lists: FilmList[];
  films: Film[];
  watches: Watch[];
}): string {
  const payload: LibraryBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: data.settings,
    lists: data.lists,
    films: data.films,
    watches: data.watches,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseLibraryBackup(jsonText: string): LibraryBackupPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup file must be a JSON object.');
  }

  const candidate = raw as Partial<LibraryBackupPayload>;
  if (!Array.isArray(candidate.films) || !Array.isArray(candidate.watches)) {
    throw new Error('Backup file is missing films or watches arrays.');
  }

  const validFilms: Film[] = candidate.films
    .filter(
      (item): item is Film =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'),
    )
    .map((item) => ({
      ...item,
      genres: Array.isArray(item.genres) ? item.genres : [],
      listIds: Array.isArray(item.listIds) ? item.listIds : [],
    }));

  const validWatches: Watch[] = candidate.watches.filter(
    (item): item is Watch =>
      Boolean(
        item &&
          typeof item.id === 'string' &&
          typeof item.filmId === 'string' &&
          typeof item.watchedAt === 'string',
      ),
  );

  const validLists: FilmList[] = Array.isArray(candidate.lists)
    ? candidate.lists.filter(
        (item): item is FilmList =>
          Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'),
      )
    : [];

  const settings: Settings =
    candidate.settings && typeof candidate.settings.heroHeading === 'string'
      ? {
          id: 'owner',
          heroHeading: candidate.settings.heroHeading,
          ownerName: candidate.settings.ownerName || DEFAULT_SETTINGS.ownerName,
          updatedAt: candidate.settings.updatedAt || new Date().toISOString(),
        }
      : { ...DEFAULT_SETTINGS };

  return {
    version: 1,
    exportedAt: candidate.exportedAt || new Date().toISOString(),
    settings,
    lists: validLists,
    films: validFilms,
    watches: validWatches,
  };
}
