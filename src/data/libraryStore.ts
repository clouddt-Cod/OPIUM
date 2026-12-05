import { useEffect, useState } from 'react';
import Dexie, { liveQuery, type Table } from 'dexie';
import { buildEditorialPosterDataUrl, buildSeedRecords, DEFAULT_SETTINGS } from '@/data/mockFilms';
import type {
  Film,
  FilmList,
  LibraryBackupPayload,
  LibrarySnapshot,
  MediaType,
  Settings,
  ShelfStatus,
  UserAccount,
  Watch,
  WatchFormat,
} from '@/data/types';
import { parseLibraryBackup, serializeLibraryBackup } from '@/lib/backup';
import { getSharedUsername, isPublicReadOnly } from '@/lib/navigation';
import { autoClassifyFilm } from '@/lib/notesImporter';

export interface OutboxRecord {
  id: string;
  entityType: 'film' | 'watch' | 'list' | 'settings';
  entityId: string;
  payload: unknown;
  createdAt: string;
}

export interface SyncPullResult {
  films: Film[];
  watches: Watch[];
  lists: FilmList[];
  settings?: Settings;
  latestSeq: number;
}

export interface RemoteSyncPort {
  readonly modeName: string;
  pullSince(sinceSeq: number): Promise<SyncPullResult>;
  pushOutbox(records: OutboxRecord[]): Promise<{ ackedIds: string[]; latestSeq: number }>;
  fetchPublicLibrary(username?: string | null): Promise<{
    owner?: { username: string; displayName: string } | null;
    films: Film[];
    watches: Watch[];
    lists: FilmList[];
    settings?: Settings;
  }>;
}

const LOCAL_ACCOUNTS_KEY = 'opium_local_accounts_v1';
const LOCAL_SESSION_KEY = 'opium_local_session_v1';
const PUBLIC_DIRTY_KEY = 'opium_public_dirty_v1';

interface LocalUserRecord extends UserAccount {
  password: string;
  films: Film[];
  watches: Watch[];
  lists: FilmList[];
  settings: Settings;
}

function readLocalAccounts(): Record<string, LocalUserRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalUserRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalAccounts(map: Record<string, LocalUserRecord>): void {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota failures
  }
}

export class InMemorySyncAdapter implements RemoteSyncPort {
  readonly modeName = 'Local archive';
  private serverSeq = 100;

  async pullSince(sinceSeq: number): Promise<SyncPullResult> {
    return {
      films: [],
      watches: [],
      lists: [],
      latestSeq: Math.max(sinceSeq, this.serverSeq),
    };
  }

  async pushOutbox(records: OutboxRecord[]): Promise<{ ackedIds: string[]; latestSeq: number }> {
    this.serverSeq += records.length;
    return {
      ackedIds: records.map((item) => item.id),
      latestSeq: this.serverSeq,
    };
  }

  async fetchPublicLibrary(username?: string | null): Promise<{
    owner?: { username: string; displayName: string } | null;
    films: Film[];
    watches: Watch[];
    lists: FilmList[];
    settings?: Settings;
  }> {
    if (username) {
      const accounts = readLocalAccounts();
      const hit = accounts[username.toLowerCase()];
      if (hit) {
        return {
          owner: { username: hit.username, displayName: hit.displayName },
          films: hit.films.filter((f) => !f.deletedAt),
          watches: hit.watches
            .filter((w) => !w.deletedAt)
            .map(({ privateNote: _omit, ...pub }) => pub),
          lists: hit.lists.filter((l) => !l.deletedAt),
          settings: hit.settings,
        };
      }
      return {
        owner: null,
        films: [],
        watches: [],
        lists: [],
      };
    }
    const seed = buildSeedRecords();
    return {
      owner: null,
      films: seed.films,
      watches: seed.watches.map(({ privateNote: _omit, ...publicWatch }) => publicWatch),
      lists: seed.lists,
      settings: seed.settings,
    };
  }
}

export class HttpSyncAdapter implements RemoteSyncPort {
  readonly modeName = 'Cloudflare D1';

  async pullSince(sinceSeq: number): Promise<SyncPullResult> {
    const res = await fetch(`/api/sync?since=${encodeURIComponent(String(sinceSeq))}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(`Sync failed (${res.status}).`);
    }
    return (await res.json()) as SyncPullResult;
  }

  async pushOutbox(records: OutboxRecord[]): Promise<{ ackedIds: string[]; latestSeq: number }> {
    const res = await fetch('/api/sync', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outbox: records }),
    });
    if (!res.ok) {
      throw new Error(`Sync upload failed (${res.status}).`);
    }
    return (await res.json()) as { ackedIds: string[]; latestSeq: number };
  }

  async fetchPublicLibrary(username?: string | null): Promise<{
    owner?: { username: string; displayName: string } | null;
    films: Film[];
    watches: Watch[];
    lists: FilmList[];
    settings?: Settings;
  }> {
    const query = username ? `?u=${encodeURIComponent(username)}` : '';
    const res = await fetch(`/api/library${query}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Public library unavailable (${res.status}).`);
    }
    return (await res.json()) as {
      owner?: { username: string; displayName: string } | null;
      films: Film[];
      watches: Watch[];
      lists: FilmList[];
      settings?: Settings;
    };
  }
}

class ScreeningRoomDB extends Dexie {
  films!: Table<Film, string>;
  watches!: Table<Watch, string>;
  lists!: Table<FilmList, string>;
  settings!: Table<Settings, string>;
  outbox!: Table<OutboxRecord, string>;

  constructor() {
    super('screening-room-archive');
    this.version(1).stores({
      films: 'id, tmdbId, title, year, director, status, createdAt, updatedAt, deletedAt, syncSeq',
      watches: 'id, filmId, watchedAt, updatedAt, deletedAt, syncSeq',
      lists: 'id, name, updatedAt, deletedAt, syncSeq',
      settings: 'id',
      outbox: 'id, entityType, entityId, createdAt',
    });
  }
}

export function generateId(prefix = ''): string {
  const bytes = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const token = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
  return prefix ? `${prefix}-${token}` : token;
}

const CLEARED_FLAG_KEY = 'sr-archive-cleared';
const SEEDED_FLAG_KEY = 'sr-archive-seeded';

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export interface AddFilmInput {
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
  genres?: string[];
  language?: string;
  actors?: string[];
  franchise?: string;
  devotional?: boolean;
  spineColor?: string;
  spineInk?: string;
  status?: ShelfStatus;
  favorite?: boolean;
  listIds?: string[];
  synopsis?: string;
  watch?: {
    watchedAt?: string;
    rating?: number;
    format?: WatchFormat;
    watchedWith?: string;
    privateNote?: string;
    seasonNumber?: number;
    seasonLabel?: string;
    episodesWatched?: number;
    episodeRange?: string;
    watchRuntimeMinutes?: number;
  };
}

export interface AddWatchInput {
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
}

const DEFAULT_SPINE_SWATCHES = [
  { bg: 'oklch(0.50 0.14 25)', ink: 'oklch(0.95 0.01 75)', hex: '#D85A43', panel: '#221210' },
  { bg: 'oklch(0.52 0.11 232)', ink: 'oklch(0.95 0.01 75)', hex: '#6EA3D2', panel: '#131A24' },
  { bg: 'oklch(0.62 0.13 70)', ink: 'oklch(0.16 0.02 60)', hex: '#E2A84B', panel: '#211B12' },
  { bg: 'oklch(0.54 0.11 150)', ink: 'oklch(0.95 0.01 75)', hex: '#68B48B', panel: '#121E17' },
  { bg: 'oklch(0.50 0.12 275)', ink: 'oklch(0.95 0.01 75)', hex: '#8894DC', panel: '#151726' },
];

function pickFallbackSwatch(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return DEFAULT_SPINE_SWATCHES[Math.abs(hash) % DEFAULT_SPINE_SWATCHES.length];
}

const isLocalDevHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');

export class LibraryStore {
  private db: ScreeningRoomDB | null = null;
  private syncPort: RemoteSyncPort;
  private memory: LibrarySnapshot;
  private listeners = new Set<() => void>();
  private seedPromise: Promise<void> | null = null;
  private currentUser: UserAccount | null = null;
  private publicOwner: { username: string; displayName: string } | null = null;
  private autoSyncTimer: number | null = null;

  constructor(syncPort: RemoteSyncPort = new InMemorySyncAdapter()) {
    this.syncPort = syncPort;
    this.memory = {
      films: [],
      watches: [],
      lists: [],
      settings: { ...DEFAULT_SETTINGS },
      pendingOutboxCount: 0,
      lastSyncSeq: 0,
      hasSeededSample: false,
      currentUser: null,
      publicOwner: null,
    };
    if (hasIndexedDb()) {
      this.db = new ScreeningRoomDB();
    }
  }

  getSyncModeLabel(): string {
    return this.syncPort.modeName;
  }

  getCurrentUser(): UserAccount | null {
    return this.currentUser;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private scheduleBackgroundSync(): void {
    if (!this.currentUser) return;
    if (isLocalDevHost) {
      void this.persistLocalAccountSnapshot();
      return;
    }
    if (this.autoSyncTimer !== null) {
      window.clearTimeout(this.autoSyncTimer);
    }
    this.autoSyncTimer = window.setTimeout(() => {
      this.autoSyncTimer = null;
      void this.syncNow().catch(() => {
        // Offline edits remain queued in Dexie outbox for next reconnect
      });
    }, 650);
  }

  private async persistLocalAccountSnapshot(): Promise<void> {
    if (!this.currentUser || !this.db) return;
    const accounts = readLocalAccounts();
    const existing = accounts[this.currentUser.username];
    if (!existing) return;
    const [films, watches, lists, settingsRow] = await Promise.all([
      this.db.films.toArray(),
      this.db.watches.toArray(),
      this.db.lists.toArray(),
      this.db.settings.get('owner'),
    ]);
    accounts[this.currentUser.username] = {
      ...existing,
      films,
      watches,
      lists,
      settings: settingsRow ?? { ...DEFAULT_SETTINGS },
    };
    writeLocalAccounts(accounts);
  }

  async checkSession(): Promise<UserAccount | null> {
    const storage = getSafeLocalStorage();
    const wasPublicPreview = storage?.getItem(PUBLIC_DIRTY_KEY) === '1';

    if (isLocalDevHost) {
      try {
        const raw = storage?.getItem(LOCAL_SESSION_KEY);
        this.currentUser = raw ? (JSON.parse(raw) as UserAccount) : null;
      } catch {
        this.currentUser = null;
      }
      if (wasPublicPreview) {
        storage?.removeItem(PUBLIC_DIRTY_KEY);
        if (this.currentUser) {
          const hit = readLocalAccounts()[this.currentUser.username];
          if (hit) {
            await this.replaceLocalDbWith(hit.films, hit.watches, hit.lists, hit.settings);
          }
        } else {
          const seed = buildSeedRecords();
          await this.replaceLocalDbWith(seed.films, seed.watches, seed.lists, seed.settings);
        }
      }
      this.emit();
      return this.currentUser;
    }

    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (!res.ok) return null;
      const body = (await res.json()) as { user?: UserAccount | null };
      this.currentUser = body.user ?? null;
      if (wasPublicPreview) {
        storage?.removeItem(PUBLIC_DIRTY_KEY);
        if (this.currentUser) {
          const pull = await this.syncPort.pullSince(0).catch(() => null);
          if (pull) {
            await this.replaceLocalDbWith(
              pull.films,
              pull.watches,
              pull.lists,
              pull.settings ?? { ...DEFAULT_SETTINGS, ownerName: this.currentUser.displayName },
            );
          }
        } else {
          const seed = buildSeedRecords();
          await this.replaceLocalDbWith(seed.films, seed.watches, seed.lists, seed.settings);
        }
      } else if (this.currentUser) {
        void this.syncNow()
          .then(() => this.enrichExistingFilmsMetadata())
          .catch(() => {});
      }
      this.emit();
      return this.currentUser;
    } catch {
      return null;
    }
  }

  async registerAccount(input: {
    username: string;
    displayName?: string;
    password: string;
    includeSampleClassics?: boolean;
  }): Promise<UserAccount> {
    getSafeLocalStorage()?.removeItem(PUBLIC_DIRTY_KEY);
    const cleanUsername = input.username.trim().toLowerCase();
    const cleanDisplay = (input.displayName ?? cleanUsername).trim() || cleanUsername;

    if (isLocalDevHost) {
      const accounts = readLocalAccounts();
      if (accounts[cleanUsername]) {
        throw new Error('That username is already taken. Sign in instead.');
      }
      const user: UserAccount = {
        id: generateId('u'),
        username: cleanUsername,
        displayName: cleanDisplay,
      };
      const seed = input.includeSampleClassics ? buildSeedRecords() : null;
      const initialSettings: Settings = {
        id: 'owner',
        heroHeading: 'OPIUM',
        ownerName: cleanDisplay,
        updatedAt: new Date().toISOString(),
      };
      accounts[cleanUsername] = {
        ...user,
        password: input.password,
        films: seed ? seed.films : [],
        watches: seed ? seed.watches : [],
        lists: seed ? seed.lists : [],
        settings: initialSettings,
      };
      writeLocalAccounts(accounts);
      getSafeLocalStorage()?.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
      this.currentUser = user;
      await this.replaceLocalDbWith(
        seed ? seed.films : [],
        seed ? seed.watches : [],
        seed ? seed.lists : [],
        initialSettings,
      );
      return user;
    }

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        username: cleanUsername,
        displayName: cleanDisplay,
        password: input.password,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { user?: UserAccount; error?: string };
    if (!res.ok || !body.user) {
      throw new Error(body.error ?? 'Could not create account.');
    }

    this.currentUser = body.user;
    const seed = input.includeSampleClassics ? buildSeedRecords() : null;
    const initialSettings: Settings = {
      id: 'owner',
      heroHeading: 'OPIUM',
      ownerName: cleanDisplay,
      updatedAt: new Date().toISOString(),
    };
    await this.replaceLocalDbWith(
      seed ? seed.films : [],
      seed ? seed.watches : [],
      seed ? seed.lists : [],
      initialSettings,
    );
    await this.enqueueAllActiveForSync();
    void this.syncNow().catch(() => {});
    this.emit();
    return body.user;
  }

  async loginAccount(input: { username: string; password: string }): Promise<UserAccount> {
    getSafeLocalStorage()?.removeItem(PUBLIC_DIRTY_KEY);
    const cleanUsername = input.username.trim().toLowerCase();

    if (isLocalDevHost) {
      const accounts = readLocalAccounts();
      const record = accounts[cleanUsername];
      if (!record || record.password !== input.password) {
        throw new Error('Invalid username or passphrase.');
      }
      const user: UserAccount = {
        id: record.id,
        username: record.username,
        displayName: record.displayName,
      };
      getSafeLocalStorage()?.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
      this.currentUser = user;
      await this.replaceLocalDbWith(record.films, record.watches, record.lists, record.settings);
      void this.enrichExistingFilmsMetadata().catch(() => {});
      return user;
    }

    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username: cleanUsername, password: input.password }),
    });
    const body = (await res.json().catch(() => ({}))) as { user?: UserAccount; error?: string };
    if (!res.ok || !body.user) {
      throw new Error(body.error ?? 'Invalid username or passphrase.');
    }

    this.currentUser = body.user;
    if (this.db) {
      await this.db.transaction(
        'rw',
        this.db.films,
        this.db.watches,
        this.db.lists,
        this.db.settings,
        this.db.outbox,
        async () => {
          await this.db!.films.clear();
          await this.db!.watches.clear();
          await this.db!.lists.clear();
          await this.db!.outbox.clear();
        },
      );
      const pull = await this.syncPort.pullSince(0);
      await this.replaceLocalDbWith(
        pull.films,
        pull.watches,
        pull.lists,
        pull.settings ?? { ...DEFAULT_SETTINGS, ownerName: body.user.displayName },
      );
    }
    this.emit();
    void this.enrichExistingFilmsMetadata().catch(() => {});
    return body.user;
  }

  async logoutAccount(): Promise<void> {
    const storage = getSafeLocalStorage();
    storage?.removeItem(PUBLIC_DIRTY_KEY);
    storage?.removeItem(CLEARED_FLAG_KEY);
    if (isLocalDevHost) {
      storage?.removeItem(LOCAL_SESSION_KEY);
    } else {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }
    this.currentUser = null;
    const seed = buildSeedRecords();
    await this.replaceLocalDbWith(seed.films, seed.watches, seed.lists, seed.settings);
  }

  private async replaceLocalDbWith(
    films: Film[],
    watches: Watch[],
    lists: FilmList[],
    settings: Settings,
  ): Promise<void> {
    getSafeLocalStorage()?.removeItem(CLEARED_FLAG_KEY);
    if (!this.db) {
      this.memory = {
        ...this.memory,
        films,
        watches,
        lists,
        settings,
        pendingOutboxCount: 0,
      };
      this.emit();
      return;
    }

    await this.db.transaction(
      'rw',
      this.db.films,
      this.db.watches,
      this.db.lists,
      this.db.settings,
      this.db.outbox,
      async () => {
        await this.db!.films.clear();
        await this.db!.watches.clear();
        await this.db!.lists.clear();
        await this.db!.outbox.clear();
        await this.db!.settings.put(settings);
        if (lists.length > 0) await this.db!.lists.bulkPut(lists);
        if (films.length > 0) await this.db!.films.bulkPut(films);
        if (watches.length > 0) await this.db!.watches.bulkPut(watches);
      },
    );
    this.emit();
  }

  async getSnapshot(): Promise<LibrarySnapshot> {
    if (!this.db) {
      return {
        ...this.memory,
        films: [...this.memory.films],
        watches: [...this.memory.watches],
        lists: [...this.memory.lists],
        currentUser: this.currentUser,
        publicOwner: this.publicOwner,
      };
    }

    const [films, watches, lists, settingsRow, outboxCount] = await Promise.all([
      this.db.films.toArray(),
      this.db.watches.toArray(),
      this.db.lists.toArray(),
      this.db.settings.get('owner'),
      this.db.outbox.count(),
    ]);

    const maxSeq = Math.max(
      0,
      ...films.map((f) => f.syncSeq ?? 0),
      ...watches.map((w) => w.syncSeq ?? 0),
      ...lists.map((l) => l.syncSeq ?? 0),
    );

    const storage = getSafeLocalStorage();
    return {
      films: films.filter((f) => !f.deletedAt),
      watches: watches.filter((w) => !w.deletedAt),
      lists: lists.filter((l) => !l.deletedAt),
      settings: settingsRow ?? { ...DEFAULT_SETTINGS },
      pendingOutboxCount: outboxCount,
      lastSyncSeq: maxSeq,
      hasSeededSample: storage?.getItem(SEEDED_FLAG_KEY) === '1',
      currentUser: this.currentUser,
      publicOwner: this.publicOwner,
    };
  }

  async ensureSampleArchive(): Promise<void> {
    if (!hasIndexedDb() || !this.db) {
      return;
    }
    const storage = getSafeLocalStorage();
    if (storage?.getItem(CLEARED_FLAG_KEY) === '1' || this.currentUser) {
      return;
    }
    if (this.seedPromise) {
      return this.seedPromise;
    }

    this.seedPromise = (async () => {
      const existingFilms = await this.db!.films.toArray();
      const seed = buildSeedRecords();
      if (existingFilms.length === 0) {
        await this.db!.transaction(
          'rw',
          this.db!.films,
          this.db!.watches,
          this.db!.lists,
          this.db!.settings,
          async () => {
            await this.db!.settings.put(seed.settings);
            await this.db!.lists.bulkPut(seed.lists);
            await this.db!.films.bulkPut(seed.films);
            await this.db!.watches.bulkPut(seed.watches);
          },
        );
        storage?.setItem(SEEDED_FLAG_KEY, '1');
        this.emit();
        return;
      }

      const existingIds = new Set(existingFilms.map((f) => f.id));
      const missingSeedFilms = seed.films.filter((f) => !existingIds.has(f.id));
      const missingFilmIds = new Set(missingSeedFilms.map((f) => f.id));
      const missingSeedWatches = seed.watches.filter((w) => missingFilmIds.has(w.filmId));
      const needsPosterBackfill = existingFilms.some(
        (f) => (!f.posterPath && f.tmdbId) || (f.id === 'film-beau-travail' && f.tmdbId === 1423),
      );
      const settingsRow = await this.db!.settings.get('owner');
      const seedById = new Map(seed.films.map((f) => [f.id, f]));
      const metadataUpdates = existingFilms
        .map((f): Film | null => {
          const seedMatch = seedById.get(f.id);
          if (!seedMatch) return null;
          const isCollidingSeedRepair = Boolean(
            seedMatch.tmdbId === 0 && f.tmdbId !== 0 && f.title !== seedMatch.title,
          );
          const targetDevotional = Boolean(seedMatch.devotional);
          const needsFix =
            isCollidingSeedRepair ||
            !f.language ||
            (f.actors?.length ?? 0) === 0 ||
            Boolean(seedMatch.franchise && !f.franchise) ||
            Boolean(f.devotional) !== targetDevotional;
          if (!needsFix) {
            return null;
          }
          if (isCollidingSeedRepair) {
            return {
              ...f,
              ...seedMatch,
              status: f.status,
              favorite: f.favorite,
              listIds: f.listIds,
              devotional: targetDevotional,
            };
          }
          return {
            ...f,
            language: f.language ?? seedMatch.language,
            actors: f.actors && f.actors.length > 0 ? f.actors : seedMatch.actors,
            franchise: f.franchise ?? seedMatch.franchise,
            devotional: targetDevotional,
          };
        })
        .filter((f): f is Film => Boolean(f));

      const needsBrandUpdate = !settingsRow || settingsRow.heroHeading === "Everything I've watched";
      if (needsPosterBackfill || missingSeedFilms.length > 0 || metadataUpdates.length > 0 || needsBrandUpdate) {
        await this.db!.transaction(
          'rw',
          this.db!.films,
          this.db!.watches,
          this.db!.lists,
          this.db!.settings,
          async () => {
            if (needsBrandUpdate) {
              await this.db!.settings.put(seed.settings);
            }
            if (needsPosterBackfill) {
              await this.db!.films.bulkPut(seed.films);
              await this.db!.watches.bulkPut(seed.watches);
            } else {
              if (missingSeedFilms.length > 0) {
                await this.db!.films.bulkPut(missingSeedFilms);
                if (missingSeedWatches.length > 0) {
                  await this.db!.watches.bulkPut(missingSeedWatches);
                }
              }
              if (metadataUpdates.length > 0) {
                await this.db!.films.bulkPut(metadataUpdates);
              }
            }
          },
        );
        this.emit();
      }
      storage?.setItem(SEEDED_FLAG_KEY, '1');
    })();

    try {
      await this.seedPromise;
    } finally {
      this.seedPromise = null;
    }
  }

  async loadSampleArchiveManually(): Promise<void> {
    const storage = getSafeLocalStorage();
    storage?.removeItem(CLEARED_FLAG_KEY);
    const seed = buildSeedRecords();

    if (!this.db) {
      this.memory = {
        ...this.memory,
        films: seed.films,
        watches: seed.watches,
        lists: seed.lists,
        settings: seed.settings,
        pendingOutboxCount: 0,
        lastSyncSeq: 100,
        hasSeededSample: true,
      };
      this.emit();
      return;
    }

    await this.db.transaction(
      'rw',
      this.db.films,
      this.db.watches,
      this.db.lists,
      this.db.settings,
      async () => {
        await this.db!.settings.put(seed.settings);
        await this.db!.lists.bulkPut(seed.lists);
        await this.db!.films.bulkPut(seed.films);
        await this.db!.watches.bulkPut(seed.watches);
      },
    );
    storage?.setItem(SEEDED_FLAG_KEY, '1');
    if (this.currentUser) {
      await this.enqueueAllActiveForSync();
      this.scheduleBackgroundSync();
    }
    this.emit();
  }

  private async enqueueOutbox(
    entityType: OutboxRecord['entityType'],
    entityId: string,
    payload: unknown,
  ): Promise<void> {
    const record: OutboxRecord = {
      id: `${entityType}:${entityId}`,
      entityType,
      entityId,
      payload,
      createdAt: new Date().toISOString(),
    };
    if (!this.db) {
      this.memory.pendingOutboxCount += 1;
      return;
    }
    await this.db.outbox.put(record);
  }

  async findMatchingFilm(
    title: string,
    year?: number,
    tmdbId?: number,
    mediaType?: MediaType,
    seasonNumber?: number,
  ): Promise<Film | undefined> {
    const normalized = title.trim().toLowerCase();
    const targetIsMovie = (mediaType ?? 'movie') === 'movie';
    const snapshot = await this.getSnapshot();
    return snapshot.films.find((film) => {
      const filmIsMovie = (film.mediaType ?? 'movie') === 'movie';
      if (tmdbId && film.tmdbId === tmdbId && filmIsMovie === targetIsMovie) {
        if ((film.seasonNumber ?? null) === (seasonNumber ?? null)) {
          return true;
        }
      }
      if (film.title.trim().toLowerCase() !== normalized) {
        return false;
      }
      if (year && film.year && film.year !== year) {
        return false;
      }
      if ((film.seasonNumber ?? null) !== (seasonNumber ?? null)) {
        return false;
      }
      return true;
    });
  }

  async addFilm(input: AddFilmInput): Promise<{ filmId: string; rewatchAdded: boolean }> {
    const now = new Date().toISOString();
    const existing = await this.findMatchingFilm(
      input.title,
      input.year,
      input.tmdbId,
      input.mediaType,
      input.seasonNumber,
    );

    if (existing && input.watch) {
      await this.addWatch({
        filmId: existing.id,
        watchedAt: input.watch.watchedAt ?? now,
        rating: input.watch.rating,
        format: input.watch.format ?? 'Streaming',
        watchedWith: input.watch.watchedWith,
        privateNote: input.watch.privateNote,
        rewatch: true,
        seasonNumber: input.watch.seasonNumber ?? input.seasonNumber,
        seasonLabel: input.watch.seasonLabel ?? input.seasonName,
        episodesWatched: input.watch.episodesWatched ?? input.episodeCount,
        episodeRange: input.watch.episodeRange,
        watchRuntimeMinutes: input.watch.watchRuntimeMinutes,
      });
      return { filmId: existing.id, rewatchAdded: true };
    }

    const swatch = pickFallbackSwatch(input.title);
    const filmId = generateId('film');
    const posterDataUrl =
      input.posterDataUrl ??
      (!input.posterPath
        ? buildEditorialPosterDataUrl({
            title: input.title,
            year: input.year,
            director: input.director,
            accentHex: swatch.hex,
            bgHex: swatch.panel,
          })
        : undefined);

    const status: ShelfStatus = input.status ?? (input.watch ? 'watched' : 'watchlist');
    const mediaType: MediaType = input.mediaType ?? 'movie';
    const resolvedRuntime =
      input.runtime ??
      (mediaType !== 'movie' && input.episodeRuntime && input.episodeCount
        ? input.episodeRuntime * input.episodeCount
        : mediaType === 'anime'
          ? 24
          : mediaType === 'tv'
            ? 45
            : 112);

    const film: Film = {
      id: filmId,
      tmdbId: input.tmdbId,
      mediaType,
      seasonNumber: input.seasonNumber,
      seasonName: input.seasonName?.trim() || undefined,
      episodeCount: input.episodeCount,
      episodeRuntime: input.episodeRuntime,
      totalSeasons: input.totalSeasons,
      title: input.title.trim(),
      year: input.year,
      director: input.director?.trim() || undefined,
      runtime: resolvedRuntime,
      posterPath: input.posterPath,
      posterDataUrl,
      backdropPath: input.backdropPath,
      genres: input.genres && input.genres.length > 0 ? input.genres : ['Drama'],
      language: input.language?.trim() || undefined,
      actors: input.actors?.map((a) => a.trim()).filter(Boolean),
      franchise: input.franchise?.trim() || undefined,
      devotional: Boolean(input.devotional),
      spineColor: input.spineColor ?? swatch.bg,
      spineInk: input.spineInk ?? swatch.ink,
      paletteExtracted: Boolean(input.spineColor),
      status,
      favorite: Boolean(input.favorite),
      listIds: input.listIds ?? [],
      synopsis: input.synopsis,
      createdAt: now,
      updatedAt: now,
      syncSeq: 0,
    };

    const watchRecord: Watch | null =
      status === 'watched' || input.watch
        ? {
            id: generateId('watch'),
            filmId,
            watchedAt: input.watch?.watchedAt ?? now,
            rating: input.watch?.rating,
            format: input.watch?.format ?? 'Streaming',
            watchedWith: input.watch?.watchedWith,
            privateNote: input.watch?.privateNote,
            rewatch: false,
            seasonNumber: input.watch?.seasonNumber ?? input.seasonNumber,
            seasonLabel: input.watch?.seasonLabel ?? input.seasonName,
            episodesWatched: input.watch?.episodesWatched ?? input.episodeCount,
            episodeRange: input.watch?.episodeRange,
            watchRuntimeMinutes: input.watch?.watchRuntimeMinutes,
            createdAt: now,
            updatedAt: now,
            syncSeq: 0,
          }
        : null;

    if (!this.db) {
      this.memory.films.push(film);
      if (watchRecord) {
        this.memory.watches.push(watchRecord);
      }
      await this.enqueueOutbox('film', film.id, film);
      if (watchRecord) {
        await this.enqueueOutbox('watch', watchRecord.id, watchRecord);
      }
      this.emit();
      return { filmId, rewatchAdded: false };
    }

    await this.db.transaction('rw', this.db.films, this.db.watches, this.db.outbox, async () => {
      await this.db!.films.put(film);
      await this.enqueueOutbox('film', film.id, film);
      if (watchRecord) {
        await this.db!.watches.put(watchRecord);
        await this.enqueueOutbox('watch', watchRecord.id, watchRecord);
      }
    });

    this.scheduleBackgroundSync();
    this.emit();
    return { filmId, rewatchAdded: false };
  }

  async addWatch(input: AddWatchInput): Promise<string> {
    const now = new Date().toISOString();
    const watchId = generateId('watch');
    const watch: Watch = {
      id: watchId,
      filmId: input.filmId,
      watchedAt: input.watchedAt,
      rating: input.rating,
      format: input.format,
      watchedWith: input.watchedWith?.trim() || undefined,
      privateNote: input.privateNote?.trim() || undefined,
      rewatch: input.rewatch,
      seasonNumber: input.seasonNumber,
      seasonLabel: input.seasonLabel?.trim() || undefined,
      episodesWatched: input.episodesWatched,
      episodeRange: input.episodeRange?.trim() || undefined,
      watchRuntimeMinutes: input.watchRuntimeMinutes,
      createdAt: now,
      updatedAt: now,
      syncSeq: 0,
    };

    if (!this.db) {
      this.memory.watches.push(watch);
      const target = this.memory.films.find((f) => f.id === input.filmId);
      if (target) {
        target.status = 'watched';
        target.updatedAt = now;
      }
      await this.enqueueOutbox('watch', watch.id, watch);
      this.emit();
      return watchId;
    }

    await this.db.transaction('rw', this.db.films, this.db.watches, this.db.outbox, async () => {
      await this.db!.watches.put(watch);
      await this.db!.films.update(input.filmId, { status: 'watched', updatedAt: now });
      const updatedFilm = await this.db!.films.get(input.filmId);
      if (updatedFilm) await this.enqueueOutbox('film', updatedFilm.id, updatedFilm);
      await this.enqueueOutbox('watch', watch.id, watch);
    });

    this.scheduleBackgroundSync();
    this.emit();
    return watchId;
  }

  async updateFilm(filmId: string, changes: Partial<Film>): Promise<void> {
    const now = new Date().toISOString();
    const patch = { ...changes, updatedAt: now };

    if (!this.db) {
      const idx = this.memory.films.findIndex((f) => f.id === filmId);
      if (idx >= 0) {
        this.memory.films[idx] = { ...this.memory.films[idx], ...patch };
        await this.enqueueOutbox('film', filmId, this.memory.films[idx]);
        this.emit();
      }
      return;
    }

    await this.db.transaction('rw', this.db.films, this.db.outbox, async () => {
      await this.db!.films.update(filmId, patch);
      const updated = await this.db!.films.get(filmId);
      if (updated) {
        await this.enqueueOutbox('film', filmId, updated);
      }
    });
    this.scheduleBackgroundSync();
    this.emit();
  }

  async updateWatch(watchId: string, changes: Partial<Watch>): Promise<void> {
    const now = new Date().toISOString();
    const patch = { ...changes, updatedAt: now };

    if (!this.db) {
      const idx = this.memory.watches.findIndex((w) => w.id === watchId);
      if (idx >= 0) {
        this.memory.watches[idx] = { ...this.memory.watches[idx], ...patch };
        await this.enqueueOutbox('watch', watchId, this.memory.watches[idx]);
        this.emit();
      }
      return;
    }

    await this.db.transaction('rw', this.db.watches, this.db.outbox, async () => {
      await this.db!.watches.update(watchId, patch);
      const updated = await this.db!.watches.get(watchId);
      if (updated) {
        await this.enqueueOutbox('watch', watchId, updated);
      }
    });
    this.scheduleBackgroundSync();
    this.emit();
  }

  async deleteFilm(filmId: string): Promise<void> {
    const deletedAt = new Date().toISOString();

    if (!this.db) {
      const film = this.memory.films.find((f) => f.id === filmId);
      if (film) {
        film.deletedAt = deletedAt;
        film.updatedAt = deletedAt;
        await this.enqueueOutbox('film', filmId, film);
      }
      for (const watch of this.memory.watches) {
        if (watch.filmId === filmId && !watch.deletedAt) {
          watch.deletedAt = deletedAt;
          watch.updatedAt = deletedAt;
          await this.enqueueOutbox('watch', watch.id, watch);
        }
      }
      this.memory.films = this.memory.films.filter((f) => !f.deletedAt);
      this.memory.watches = this.memory.watches.filter((w) => !w.deletedAt);
      this.emit();
      return;
    }

    await this.db.transaction('rw', this.db.films, this.db.watches, this.db.outbox, async () => {
      await this.db!.films.update(filmId, { deletedAt, updatedAt: deletedAt });
      const film = await this.db!.films.get(filmId);
      if (film) {
        await this.enqueueOutbox('film', filmId, film);
      }
      const linkedWatches = await this.db!.watches.where('filmId').equals(filmId).toArray();
      for (const watch of linkedWatches) {
        if (!watch.deletedAt) {
          await this.db!.watches.update(watch.id, { deletedAt, updatedAt: deletedAt });
          await this.enqueueOutbox('watch', watch.id, { ...watch, deletedAt, updatedAt: deletedAt });
        }
      }
    });
    this.scheduleBackgroundSync();
    this.emit();
  }

  async updateSettings(changes: Partial<Settings>): Promise<void> {
    const now = new Date().toISOString();

    if (!this.db) {
      this.memory.settings = { ...this.memory.settings, ...changes, updatedAt: now };
      await this.enqueueOutbox('settings', 'owner', this.memory.settings);
      this.emit();
      return;
    }

    const current = (await this.db.settings.get('owner')) ?? { ...DEFAULT_SETTINGS };
    const next: Settings = { ...current, ...changes, id: 'owner', updatedAt: now };
    await this.db.transaction('rw', this.db.settings, this.db.outbox, async () => {
      await this.db!.settings.put(next);
      await this.enqueueOutbox('settings', 'owner', next);
    });
    this.scheduleBackgroundSync();
    this.emit();
  }

  /**
   * Non-destructively fills missing language, cast, universe, and devotional tags on
   * existing logged films (e.g. after updating an already-registered account), preserving
   * all ratings, watch dates, notes, lists, and titles.
   */
  async enrichExistingFilmsMetadata(): Promise<number> {
    if (!this.db) return 0;
    const films = await this.db.films.toArray();
    const activeFilms = films.filter((f) => !f.deletedAt);
    if (activeFilms.length === 0) return 0;

    const seed = buildSeedRecords();
    const seedById = new Map(seed.films.map((f) => [f.id, f]));
    const seedByTmdbId = new Map(seed.films.filter((f) => f.tmdbId).map((f) => [f.tmdbId!, f]));

    const updates: Film[] = [];
    const needsRemoteTmdb: Film[] = [];
    const now = new Date().toISOString();

    for (const film of activeFilms) {
      const seedMatch = seedById.get(film.id) ?? (film.tmdbId ? seedByTmdbId.get(film.tmdbId) : undefined);
      const isCollidingSeedRepair = Boolean(
        seedById.has(film.id) &&
          seedMatch &&
          seedMatch.tmdbId === 0 &&
          film.tmdbId !== 0 &&
          film.title !== seedMatch.title,
      );
      const effectiveFilm = isCollidingSeedRepair && seedMatch ? { ...film, ...seedMatch, status: film.status, favorite: film.favorite, listIds: film.listIds } : film;

      const classified = autoClassifyFilm({
        title: effectiveFilm.title,
        genres: effectiveFilm.genres,
        synopsis: effectiveFilm.synopsis,
        franchise: effectiveFilm.franchise ?? seedMatch?.franchise,
        devotional: seedMatch ? Boolean(seedMatch.devotional) : undefined,
      });

      const nextLanguage = effectiveFilm.language || seedMatch?.language;
      const nextActors = effectiveFilm.actors && effectiveFilm.actors.length > 0 ? effectiveFilm.actors : seedMatch?.actors;
      const nextFranchise = effectiveFilm.franchise || classified.franchise;
      // Repair starter films accidentally tagged devotional by earlier broad matching
      const nextDevotional = seedMatch
        ? Boolean(seedMatch.devotional)
        : classified.devotional;

      const changed =
        isCollidingSeedRepair ||
        nextLanguage !== film.language ||
        (!film.actors?.length && Boolean(nextActors?.length)) ||
        nextFranchise !== film.franchise ||
        nextDevotional !== Boolean(film.devotional);

      if (changed) {
        updates.push({
          ...effectiveFilm,
          language: nextLanguage,
          actors: nextActors,
          franchise: nextFranchise,
          devotional: nextDevotional,
          updatedAt: now,
        });
      }

      if (effectiveFilm.tmdbId && effectiveFilm.tmdbId > 0 && (!nextLanguage || !nextActors?.length)) {
        needsRemoteTmdb.push(effectiveFilm);
      }
    }

    // Fetch missing TMDB details for older custom-logged films (small safe batch)
    if (typeof fetch === 'function' && needsRemoteTmdb.length > 0) {
      const slice = needsRemoteTmdb.slice(0, 12);
      for (let i = 0; i < slice.length; i += 3) {
        const batch = slice.slice(i, i + 3);
        await Promise.all(
          batch.map(async (film) => {
            try {
              const endpoint =
                (film.mediaType ?? 'movie') === 'movie' ? '/api/tmdb/movie' : '/api/tmdb/tv';
              const res = await fetch(`${endpoint}?id=${encodeURIComponent(String(film.tmdbId))}`, {
                credentials: 'include',
              });
              if (!res.ok) return;
              const d = (await res.json()) as {
                language?: string;
                actors?: string[];
                franchise?: string;
                devotional?: boolean;
                keywords?: string[];
              };
              const base = updates.find((u) => u.id === film.id) ?? film;
              const auto = autoClassifyFilm({
                title: base.title,
                genres: base.genres,
                synopsis: base.synopsis,
                keywords: d.keywords,
                franchise: base.franchise || d.franchise,
                devotional: base.devotional || d.devotional,
              });
              const updated: Film = {
                ...base,
                language: base.language || d.language,
                actors: base.actors && base.actors.length > 0 ? base.actors : d.actors,
                franchise: base.franchise || auto.franchise,
                devotional: Boolean(base.devotional) || auto.devotional,
                updatedAt: now,
              };
              const existingIdx = updates.findIndex((u) => u.id === film.id);
              if (existingIdx >= 0) {
                updates[existingIdx] = updated;
              } else if (
                updated.language !== film.language ||
                (!film.actors?.length && Boolean(updated.actors?.length)) ||
                updated.franchise !== film.franchise ||
                updated.devotional !== Boolean(film.devotional)
              ) {
                updates.push(updated);
              }
            } catch {
              // Ignore offline/network errors cleanly
            }
          }),
        );
      }
    }

    if (updates.length === 0) return 0;

    await this.db.transaction('rw', this.db.films, this.db.outbox, async () => {
      await this.db!.films.bulkPut(updates);
      if (this.currentUser) {
        for (const film of updates) {
          await this.db!.outbox.put({
            id: `film:${film.id}`,
            entityType: 'film',
            entityId: film.id,
            payload: film,
            createdAt: now,
          });
        }
      }
    });

    if (this.currentUser) {
      this.scheduleBackgroundSync();
    }
    this.emit();
    return updates.length;
  }

  async syncNow(): Promise<{ synced: number; latestSeq: number }> {
    if (!this.db) {
      const pending = this.memory.pendingOutboxCount;
      this.memory.pendingOutboxCount = 0;
      this.memory.lastSyncSeq += pending;
      this.emit();
      return { synced: pending, latestSeq: this.memory.lastSyncSeq };
    }

    const rawOutbox = await this.db.outbox.toArray();
    // Coalesce any duplicate legacy outbox records keeping only the latest per entity
    const dedupMap = new Map<string, OutboxRecord>();
    for (const item of rawOutbox) {
      const key = `${item.entityType}:${item.entityId}`;
      const existing = dedupMap.get(key);
      if (!existing || item.createdAt.localeCompare(existing.createdAt) >= 0) {
        dedupMap.set(key, item);
      }
    }
    const staleIds = rawOutbox
      .filter((item) => dedupMap.get(`${item.entityType}:${item.entityId}`)?.id !== item.id)
      .map((item) => item.id);
    if (staleIds.length > 0) {
      await this.db.outbox.bulkDelete(staleIds);
    }

    const outbox = [...dedupMap.values()];
    let ackedCount = 0;
    let latestSeq = 0;

    if (outbox.length > 0) {
      const pushedVersionById = new Map(outbox.map((item) => [item.id, item.createdAt]));
      const pushRes = await this.syncPort.pushOutbox(outbox);
      ackedCount = pushRes.ackedIds.length;
      latestSeq = pushRes.latestSeq;
      if (pushRes.ackedIds.length > 0) {
        const latestRows = await this.db.outbox.bulkGet(pushRes.ackedIds);
        const safeDeleteIds = pushRes.ackedIds.filter((id, idx) => {
          const currentRow = latestRows[idx];
          return currentRow && currentRow.createdAt === pushedVersionById.get(id);
        });
        if (safeDeleteIds.length > 0) {
          await this.db.outbox.bulkDelete(safeDeleteIds);
        }
      }
    }

    const snap = await this.getSnapshot();
    const pullRes = await this.syncPort.pullSince(snap.lastSyncSeq);
    latestSeq = Math.max(latestSeq, pullRes.latestSeq);

    if (pullRes.films.length > 0 || pullRes.watches.length > 0 || pullRes.lists.length > 0 || pullRes.settings) {
      await this.db.transaction(
        'rw',
        this.db.films,
        this.db.watches,
        this.db.lists,
        this.db.settings,
        async () => {
          if (pullRes.films.length > 0) await this.db!.films.bulkPut(pullRes.films);
          if (pullRes.watches.length > 0) await this.db!.watches.bulkPut(pullRes.watches);
          if (pullRes.lists.length > 0) await this.db!.lists.bulkPut(pullRes.lists);
          if (pullRes.settings) await this.db!.settings.put(pullRes.settings);
        },
      );
    }

    if (isLocalDevHost) {
      await this.persistLocalAccountSnapshot();
    }

    this.emit();
    return { synced: ackedCount, latestSeq };
  }

  async exportBackup(): Promise<string> {
    if (!this.db) {
      return serializeLibraryBackup({
        settings: this.memory.settings,
        lists: this.memory.lists,
        films: this.memory.films,
        watches: this.memory.watches,
      });
    }

    const [films, watches, lists, settingsRow] = await Promise.all([
      this.db.films.toArray(),
      this.db.watches.toArray(),
      this.db.lists.toArray(),
      this.db.settings.get('owner'),
    ]);

    return serializeLibraryBackup({
      settings: settingsRow ?? { ...DEFAULT_SETTINGS },
      lists: lists.filter((l) => !l.deletedAt),
      films: films.filter((f) => !f.deletedAt),
      watches: watches.filter((w) => !w.deletedAt),
    });
  }

  async restoreBackup(jsonText: string): Promise<{ filmsRestored: number; watchesRestored: number }> {
    const payload: LibraryBackupPayload = parseLibraryBackup(jsonText);
    const storage = getSafeLocalStorage();
    storage?.removeItem(CLEARED_FLAG_KEY);

    if (!this.db) {
      this.memory = {
        ...this.memory,
        films: payload.films,
        watches: payload.watches,
        lists: payload.lists,
        settings: payload.settings,
        pendingOutboxCount: 0,
        lastSyncSeq: this.memory.lastSyncSeq,
        hasSeededSample: true,
      };
      this.emit();
      return { filmsRestored: payload.films.length, watchesRestored: payload.watches.length };
    }

    await this.db.transaction(
      'rw',
      this.db.films,
      this.db.watches,
      this.db.lists,
      this.db.settings,
      async () => {
        await this.db!.films.clear();
        await this.db!.watches.clear();
        await this.db!.lists.clear();
        await this.db!.settings.put(payload.settings);
        await this.db!.lists.bulkPut(payload.lists);
        await this.db!.films.bulkPut(payload.films);
        await this.db!.watches.bulkPut(payload.watches);
      },
    );

    if (this.currentUser) {
      await this.enqueueAllActiveForSync();
      this.scheduleBackgroundSync();
    }
    this.emit();
    return { filmsRestored: payload.films.length, watchesRestored: payload.watches.length };
  }

  async enqueueAllActiveForSync(): Promise<number> {
    if (!this.db) return 0;
    const [films, watches, lists, settingsRow] = await Promise.all([
      this.db.films.toArray(),
      this.db.watches.toArray(),
      this.db.lists.toArray(),
      this.db.settings.get('owner'),
    ]);
    let count = 0;
    await this.db.transaction('rw', this.db.outbox, async () => {
      await this.db!.outbox.clear();
      for (const film of films) {
        await this.db!.outbox.put({
          id: `film:${film.id}`,
          entityType: 'film',
          entityId: film.id,
          payload: film,
          createdAt: new Date().toISOString(),
        });
        count += 1;
      }
      for (const watch of watches) {
        await this.db!.outbox.put({
          id: `watch:${watch.id}`,
          entityType: 'watch',
          entityId: watch.id,
          payload: watch,
          createdAt: new Date().toISOString(),
        });
        count += 1;
      }
      for (const list of lists) {
        await this.db!.outbox.put({
          id: `list:${list.id}`,
          entityType: 'list',
          entityId: list.id,
          payload: list,
          createdAt: new Date().toISOString(),
        });
        count += 1;
      }
      if (settingsRow) {
        await this.db!.outbox.put({
          id: 'settings:owner',
          entityType: 'settings',
          entityId: 'owner',
          payload: settingsRow,
          createdAt: new Date().toISOString(),
        });
        count += 1;
      }
    });
    return count;
  }

  async hydrateFromPublicApiIfAvailable(username?: string | null): Promise<boolean> {
    if (!this.db) return false;
    try {
      const data = await this.syncPort.fetchPublicLibrary(username);
      this.publicOwner = data.owner ?? null;
      if (!data.owner && (!data.films || data.films.length === 0)) {
        if (username) {
          getSafeLocalStorage()?.setItem(PUBLIC_DIRTY_KEY, '1');
          await this.replaceLocalDbWith([], [], [], { ...DEFAULT_SETTINGS });
          return true;
        }
        return false;
      }
      getSafeLocalStorage()?.setItem(PUBLIC_DIRTY_KEY, '1');
      await this.replaceLocalDbWith(
        data.films,
        data.watches,
        data.lists,
        data.settings ?? { ...DEFAULT_SETTINGS },
      );
      return true;
    } catch {
      return false;
    }
  }

  async clearAllData(): Promise<void> {
    const storage = getSafeLocalStorage();
    storage?.setItem(CLEARED_FLAG_KEY, '1');
    storage?.removeItem(SEEDED_FLAG_KEY);

    if (!this.db) {
      this.memory = {
        ...this.memory,
        films: [],
        watches: [],
        lists: [],
        settings: { ...DEFAULT_SETTINGS },
        pendingOutboxCount: 0,
        lastSyncSeq: 0,
        hasSeededSample: false,
      };
      this.emit();
      return;
    }

    await this.db.transaction(
      'rw',
      this.db.films,
      this.db.watches,
      this.db.lists,
      this.db.settings,
      this.db.outbox,
      async () => {
        await this.db!.films.clear();
        await this.db!.watches.clear();
        await this.db!.lists.clear();
        await this.db!.settings.clear();
        await this.db!.outbox.clear();
      },
    );
    this.emit();
  }
}

export const libraryStore = new LibraryStore(
  isLocalDevHost ? new InMemorySyncAdapter() : new HttpSyncAdapter(),
);

const EMPTY_SNAPSHOT: LibrarySnapshot = {
  films: [],
  watches: [],
  lists: [],
  settings: { ...DEFAULT_SETTINGS },
  pendingOutboxCount: 0,
  lastSyncSeq: 0,
  hasSeededSample: false,
  currentUser: null,
  publicOwner: null,
};

let didInitialSessionCheck = false;

export function useLibrarySnapshot(options?: { seedIfEmpty?: boolean }): LibrarySnapshot {
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(EMPTY_SNAPSHOT);
  const seedIfEmpty = options?.seedIfEmpty ?? true;

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const next = await libraryStore.getSnapshot();
      if (active) {
        setSnapshot(next);
      }
    };

    const bootstrap = async () => {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const sharedUser = getSharedUsername(search);
      const isPublic = isPublicReadOnly(search);

      if (isPublic) {
        const hydrated = await libraryStore.hydrateFromPublicApiIfAvailable(sharedUser);
        if (!hydrated && seedIfEmpty && !sharedUser) {
          await libraryStore.ensureSampleArchive();
        }
        await refresh();
        return;
      }

      if (!didInitialSessionCheck) {
        didInitialSessionCheck = true;
        await libraryStore.checkSession();
      }

      if (seedIfEmpty && typeof indexedDB !== 'undefined') {
        await libraryStore.ensureSampleArchive();
      }
      await refresh();
    };

    void bootstrap();

    const handleResumeSync = () => {
      const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
      if (isPublicReadOnly(currentSearch)) return;
      if (document.visibilityState === 'visible' && libraryStore.getCurrentUser()) {
        void libraryStore.syncNow().catch(() => {});
      }
    };

    const handleOnlineSync = () => {
      const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
      if (!isPublicReadOnly(currentSearch) && libraryStore.getCurrentUser()) {
        void libraryStore.syncNow().catch(() => {});
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResumeSync);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineSync);
    }

    const unsubscribeStore = libraryStore.subscribe(() => {
      void refresh();
    });

    if (typeof indexedDB !== 'undefined') {
      const subscription = liveQuery(() => libraryStore.getSnapshot()).subscribe({
        next: (value) => {
          if (active) {
            setSnapshot(value);
          }
        },
      });
      return () => {
        active = false;
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleResumeSync);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', handleOnlineSync);
        }
        unsubscribeStore();
        subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResumeSync);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineSync);
      }
      unsubscribeStore();
    };
  }, [seedIfEmpty]);

  return snapshot;
}
