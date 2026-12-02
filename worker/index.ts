interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface Env {
  DB: {
    prepare(query: string): D1PreparedStatement;
    batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
  };
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  SESSION_HMAC_KEY?: string;
  OWNER_SECRET?: string;
  TMDB_TOKEN?: string;
}

interface SessionClaims {
  uid: string;
  username: string;
  displayName: string;
  exp: number;
}

const POSTER_PATH_ALLOWLIST = /^w(185|342|780|1280)\/[a-zA-Z0-9]+\.(jpg|png|webp)$/;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{1,23}$/;
const SESSION_COOKIE_NAME = 'opium_session';
const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): Promise<boolean> {
  if (a.length !== b.length) return false;
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (left: ArrayBufferView, right: ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPassword(password: string, saltHex?: string): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  if (!saltBytes) throw new Error('Invalid salt');
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return {
    hashHex: toHex(derived),
    saltHex: toHex(saltBytes),
  };
}

async function signSessionClaims(claims: SessionClaims, secret: string): Promise<string> {
  const payloadB64 = btoa(unescape(encodeURIComponent(JSON.stringify(claims))));
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return `${payloadB64}.${toHex(sig)}`;
}

async function verifySessionCookie(request: Request, secret?: string): Promise<SessionClaims | null> {
  if (!secret) return null;
  const cookieHeader = request.headers.get('Cookie') ?? '';
  const match = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!match) return null;
  const token = match.slice(SESSION_COOKIE_NAME.length + 1);
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sigHex = token.slice(dot + 1);
  const sigBytes = fromHex(sigHex);
  if (!sigBytes) return null;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64)),
  );
  if (!(await constantTimeEqualBytes(sigBytes, expectedSig))) {
    return null;
  }

  try {
    const claims = JSON.parse(decodeURIComponent(escape(atob(payloadB64)))) as SessionClaims;
    if (!claims?.uid || !claims?.username || Date.now() > claims.exp) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

function sessionCookieHeader(token: string, maxAge = 2592000): string {
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const LANG_LABELS: Record<string, string> = {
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

function mapTmdbLanguage(code?: string): string | undefined {
  if (!code) return undefined;
  const clean = code.trim().toLowerCase();
  return LANG_LABELS[clean] ?? (clean.length <= 3 ? clean.toUpperCase() : code);
}

let didEnsureFilmColumns = false;
async function ensureExtendedFilmColumns(db: Env['DB']): Promise<void> {
  if (didEnsureFilmColumns) return;
  try {
    const info = await db.prepare('PRAGMA table_info(films)').all<{ name?: string }>();
    const cols = new Set((info.results ?? []).map((r) => String(r.name ?? '')));
    const alters: D1PreparedStatement[] = [];
    if (!cols.has('language')) alters.push(db.prepare('ALTER TABLE films ADD COLUMN language TEXT'));
    if (!cols.has('actors_json')) {
      alters.push(db.prepare("ALTER TABLE films ADD COLUMN actors_json TEXT NOT NULL DEFAULT '[]'"));
    }
    if (!cols.has('franchise')) alters.push(db.prepare('ALTER TABLE films ADD COLUMN franchise TEXT'));
    if (!cols.has('devotional')) {
      alters.push(db.prepare('ALTER TABLE films ADD COLUMN devotional INTEGER NOT NULL DEFAULT 0'));
    }
    if (alters.length > 0) {
      await db.batch(alters);
    }
    didEnsureFilmColumns = true;
  } catch {
    // Allow retry cleanly on transient cold-start races
  }
}

function mapFilmRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    tmdbId: typeof row.tmdb_id === 'number' ? row.tmdb_id : undefined,
    title: String(row.title),
    year: typeof row.year === 'number' ? row.year : undefined,
    director: typeof row.director === 'string' ? row.director : undefined,
    runtime: typeof row.runtime === 'number' ? row.runtime : undefined,
    posterPath: typeof row.poster_path === 'string' ? row.poster_path : undefined,
    backdropPath: typeof row.backdrop_path === 'string' ? row.backdrop_path : undefined,
    tagline: typeof row.tagline === 'string' ? row.tagline : undefined,
    genres: parseJsonArray(row.genres_json),
    language: typeof row.language === 'string' ? row.language : undefined,
    actors: parseJsonArray(row.actors_json),
    franchise: typeof row.franchise === 'string' ? row.franchise : undefined,
    devotional: Boolean(row.devotional),
    spineColor: String(row.spine_color ?? 'oklch(0.46 0.12 160)'),
    spineInk: typeof row.spine_ink === 'string' ? row.spine_ink : undefined,
    status: row.status === 'watchlist' ? 'watchlist' : 'watched',
    favorite: Boolean(row.favorite),
    listIds: parseJsonArray(row.list_ids_json),
    synopsis: typeof row.synopsis === 'string' ? row.synopsis : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: typeof row.deleted_at === 'string' ? row.deleted_at : undefined,
    syncSeq: Number(row.sync_seq ?? 0),
  };
}

function mapWatchRow(row: Record<string, unknown>, includePrivate: boolean) {
  const base = {
    id: String(row.id),
    filmId: String(row.film_id),
    watchedAt: String(row.watched_at),
    rating: typeof row.rating === 'number' ? row.rating : undefined,
    format: String(row.format ?? 'Streaming'),
    watchedWith: typeof row.watched_with === 'string' ? row.watched_with : undefined,
    rewatch: Boolean(row.rewatch),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: typeof row.deleted_at === 'string' ? row.deleted_at : undefined,
    syncSeq: Number(row.sync_seq ?? 0),
  };
  return includePrivate && typeof row.private_note === 'string'
    ? { ...base, privateNote: row.private_note }
    : base;
}

function mapListRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    description: typeof row.description === 'string' ? row.description : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: typeof row.deleted_at === 'string' ? row.deleted_at : undefined,
    syncSeq: Number(row.sync_seq ?? 0),
  };
}

function mapSettingsRow(row: Record<string, unknown> | null) {
  if (!row) return undefined;
  return {
    id: 'owner' as const,
    heroHeading: String(row.hero_heading ?? 'OPIUM'),
    ownerName: String(row.owner_name ?? 'OPIUM Archive'),
    updatedAt: String(row.updated_at),
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const hmacSecret = env.SESSION_HMAC_KEY ?? env.OWNER_SECRET;

    if (pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        hasDb: Boolean(env.DB),
        hasHmac: Boolean(hmacSecret),
        hasTmdb: Boolean(env.TMDB_TOKEN),
      });
    }

    if (pathname === '/api/auth/register' && request.method === 'POST') {
      if (!hmacSecret) {
        return jsonResponse({ error: 'SESSION_HMAC_KEY is not configured.' }, 503);
      }
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        displayName?: string;
        password?: string;
      };
      const username = (body.username ?? '').trim().toLowerCase();
      const displayName = (body.displayName ?? username).trim().slice(0, 40) || username;
      const password = body.password ?? '';

      if (!USERNAME_PATTERN.test(username)) {
        return jsonResponse(
          { error: 'Username must be 2 to 24 lowercase letters, digits, hyphens, or underscores.' },
          400,
        );
      }
      if (password.length < 6) {
        return jsonResponse({ error: 'Passphrase must be at least 6 characters.' }, 400);
      }

      const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
        .bind(username)
        .first();
      if (existing) {
        return jsonResponse({ error: 'That username is already taken. Sign in instead.' }, 409);
      }

      const uid = `u_${toHex(crypto.getRandomValues(new Uint8Array(8)))}`;
      const { hashHex, saltHex } = await hashPassword(password);
      const now = new Date().toISOString();

      await env.DB.batch([
        env.DB.prepare(
          'INSERT INTO users (id, username, display_name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).bind(uid, username, displayName, hashHex, saltHex, now),
        env.DB.prepare(
          'INSERT OR IGNORE INTO settings (user_id, hero_heading, owner_name, updated_at) VALUES (?, ?, ?, ?)',
        ).bind(uid, 'OPIUM', displayName, now),
        env.DB.prepare('INSERT OR IGNORE INTO sync_state (user_id, seq) VALUES (?, 0)').bind(uid),
      ]);

      const claims: SessionClaims = {
        uid,
        username,
        displayName,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
      };
      const token = await signSessionClaims(claims, hmacSecret);
      return jsonResponse(
        { user: { id: uid, username, displayName } },
        201,
        { 'Set-Cookie': sessionCookieHeader(token) },
      );
    }

    if (pathname === '/api/auth/login' && request.method === 'POST') {
      if (!hmacSecret) {
        return jsonResponse({ error: 'SESSION_HMAC_KEY is not configured.' }, 503);
      }
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
      };
      const username = (body.username ?? '').trim().toLowerCase();
      const password = body.password ?? '';

      const userRow = await env.DB.prepare(
        'SELECT id, username, display_name, password_hash, password_salt FROM users WHERE username = ?',
      )
        .bind(username)
        .first<{
          id: string;
          username: string;
          display_name: string;
          password_hash: string;
          password_salt: string;
        }>();

      if (!userRow) {
        return jsonResponse({ error: 'Invalid username or passphrase.' }, 401);
      }

      const { hashHex } = await hashPassword(password, userRow.password_salt);
      const valid = await constantTimeEqualBytes(
        fromHex(hashHex) ?? new Uint8Array(),
        fromHex(userRow.password_hash) ?? new Uint8Array(),
      );
      if (!valid) {
        return jsonResponse({ error: 'Invalid username or passphrase.' }, 401);
      }

      const claims: SessionClaims = {
        uid: userRow.id,
        username: userRow.username,
        displayName: userRow.display_name,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
      };
      const token = await signSessionClaims(claims, hmacSecret);
      return jsonResponse(
        { user: { id: userRow.id, username: userRow.username, displayName: userRow.display_name } },
        200,
        { 'Set-Cookie': sessionCookieHeader(token) },
      );
    }

    if (pathname === '/api/auth/logout' && request.method === 'POST') {
      return jsonResponse(
        { ok: true },
        200,
        { 'Set-Cookie': sessionCookieHeader('cleared', 0) },
      );
    }

    if (pathname === '/api/auth/me' && request.method === 'GET') {
      const claims = await verifySessionCookie(request, hmacSecret);
      if (!claims) {
        return jsonResponse({ user: null }, 200);
      }
      return jsonResponse({
        user: { id: claims.uid, username: claims.username, displayName: claims.displayName },
      });
    }

    // Public read-only shelf for a requested ?u=username (or first user if omitted) — never leaks private_note
    if (pathname === '/api/library' && request.method === 'GET') {
      await ensureExtendedFilmColumns(env.DB);
      const requestedUser = (url.searchParams.get('u') ?? '').trim().toLowerCase();
      const targetUser = requestedUser
        ? await env.DB.prepare('SELECT id, username, display_name FROM users WHERE username = ?')
            .bind(requestedUser)
            .first<{ id: string; username: string; display_name: string }>()
        : await env.DB.prepare(
            'SELECT u.id, u.username, u.display_name FROM users u WHERE EXISTS (SELECT 1 FROM films f WHERE f.user_id = u.id AND f.deleted_at IS NULL) ORDER BY u.created_at ASC LIMIT 1',
          ).first<{ id: string; username: string; display_name: string }>();

      if (!targetUser) {
        return jsonResponse(
          { films: [], watches: [], lists: [], settings: undefined, owner: null },
          200,
          { 'Cache-Control': 'no-store' },
        );
      }

      const [filmsRes, watchesRes, listsRes, settingsRow] = await Promise.all([
        env.DB.prepare(
          'SELECT id, tmdb_id, title, year, director, runtime, poster_path, backdrop_path, tagline, genres_json, language, actors_json, franchise, devotional, spine_color, spine_ink, status, favorite, list_ids_json, synopsis, created_at, updated_at, sync_seq FROM films WHERE user_id = ? AND deleted_at IS NULL',
        )
          .bind(targetUser.id)
          .all(),
        env.DB.prepare(
          'SELECT id, film_id, watched_at, rating, format, watched_with, rewatch, created_at, updated_at, sync_seq FROM watches WHERE user_id = ? AND deleted_at IS NULL',
        )
          .bind(targetUser.id)
          .all(),
        env.DB.prepare(
          'SELECT id, name, description, created_at, updated_at, sync_seq FROM lists WHERE user_id = ? AND deleted_at IS NULL',
        )
          .bind(targetUser.id)
          .all(),
        env.DB.prepare(
          'SELECT hero_heading, owner_name, updated_at FROM settings WHERE user_id = ?',
        )
          .bind(targetUser.id)
          .first(),
      ]);

      return jsonResponse(
        {
          owner: { username: targetUser.username, displayName: targetUser.display_name },
          films: filmsRes.results.map(mapFilmRow),
          watches: watchesRes.results.map((r) => mapWatchRow(r, false)),
          lists: listsRes.results.map(mapListRow),
          settings: mapSettingsRow(settingsRow),
        },
        200,
        { 'Cache-Control': 'no-store' },
      );
    }

    if (pathname === '/api/sync') {
      const claims = await verifySessionCookie(request, hmacSecret);
      if (!claims) {
        return jsonResponse({ error: 'Sign in required to sync.' }, 401);
      }
      await ensureExtendedFilmColumns(env.DB);

      if (request.method === 'GET') {
        const since = Number.parseInt(url.searchParams.get('since') ?? '0', 10) || 0;
        const [filmsRes, watchesRes, listsRes, settingsRow, seqRow] = await Promise.all([
          env.DB.prepare('SELECT * FROM films WHERE user_id = ? AND sync_seq > ?')
            .bind(claims.uid, since)
            .all(),
          env.DB.prepare('SELECT * FROM watches WHERE user_id = ? AND sync_seq > ?')
            .bind(claims.uid, since)
            .all(),
          env.DB.prepare('SELECT * FROM lists WHERE user_id = ? AND sync_seq > ?')
            .bind(claims.uid, since)
            .all(),
          env.DB.prepare(
            'SELECT hero_heading, owner_name, updated_at FROM settings WHERE user_id = ?',
          )
            .bind(claims.uid)
            .first(),
          env.DB.prepare('SELECT seq FROM sync_state WHERE user_id = ?')
            .bind(claims.uid)
            .first<{ seq: number }>(),
        ]);

        return jsonResponse({
          films: filmsRes.results.map(mapFilmRow),
          watches: watchesRes.results.map((r) => mapWatchRow(r, true)),
          lists: listsRes.results.map(mapListRow),
          settings: mapSettingsRow(settingsRow),
          latestSeq: seqRow?.seq ?? since,
        });
      }

      if (request.method === 'POST') {
        const payload = (await request.json().catch(() => ({}))) as {
          outbox?: Array<{
            id: string;
            entityType: 'film' | 'watch' | 'list' | 'settings';
            entityId: string;
            payload: Record<string, unknown>;
          }>;
        };
        const outbox = Array.isArray(payload.outbox) ? payload.outbox : [];
        const seqStartRow = await env.DB.prepare('SELECT seq FROM sync_state WHERE user_id = ?')
          .bind(claims.uid)
          .first<{ seq: number }>();
        let currentSeq = seqStartRow?.seq ?? 0;
        const ackedIds: string[] = [];
        const statements: D1PreparedStatement[] = [];

        for (const entry of outbox) {
          currentSeq += 1;
          const p = entry.payload ?? {};

          if (entry.entityType === 'film') {
            statements.push(
              env.DB.prepare(
                `INSERT INTO films (user_id, id, tmdb_id, title, year, director, runtime, poster_path, backdrop_path, tagline, genres_json, language, actors_json, franchise, devotional, spine_color, spine_ink, status, favorite, list_ids_json, synopsis, created_at, updated_at, deleted_at, sync_seq)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(user_id, id) DO UPDATE SET
                   tmdb_id = excluded.tmdb_id,
                   title = excluded.title,
                   year = excluded.year,
                   director = excluded.director,
                   runtime = excluded.runtime,
                   poster_path = excluded.poster_path,
                   backdrop_path = excluded.backdrop_path,
                   tagline = excluded.tagline,
                   genres_json = excluded.genres_json,
                   language = excluded.language,
                   actors_json = excluded.actors_json,
                   franchise = excluded.franchise,
                   devotional = excluded.devotional,
                   spine_color = excluded.spine_color,
                   spine_ink = excluded.spine_ink,
                   status = excluded.status,
                   favorite = excluded.favorite,
                   list_ids_json = excluded.list_ids_json,
                   synopsis = excluded.synopsis,
                   updated_at = excluded.updated_at,
                   deleted_at = excluded.deleted_at,
                   sync_seq = excluded.sync_seq`,
              ).bind(
                claims.uid,
                String(p.id ?? entry.entityId),
                typeof p.tmdbId === 'number' ? p.tmdbId : null,
                String(p.title ?? 'Untitled'),
                typeof p.year === 'number' ? p.year : null,
                typeof p.director === 'string' ? p.director : null,
                typeof p.runtime === 'number' ? p.runtime : null,
                typeof p.posterPath === 'string' ? p.posterPath : null,
                typeof p.backdropPath === 'string' ? p.backdropPath : null,
                typeof p.tagline === 'string' ? p.tagline : null,
                JSON.stringify(Array.isArray(p.genres) ? p.genres : []),
                typeof p.language === 'string' ? p.language : null,
                JSON.stringify(Array.isArray(p.actors) ? p.actors : []),
                typeof p.franchise === 'string' ? p.franchise : null,
                p.devotional ? 1 : 0,
                String(p.spineColor ?? 'oklch(0.46 0.12 160)'),
                typeof p.spineInk === 'string' ? p.spineInk : null,
                p.status === 'watchlist' ? 'watchlist' : 'watched',
                p.favorite ? 1 : 0,
                JSON.stringify(Array.isArray(p.listIds) ? p.listIds : []),
                typeof p.synopsis === 'string' ? p.synopsis : null,
                String(p.createdAt ?? new Date().toISOString()),
                String(p.updatedAt ?? new Date().toISOString()),
                typeof p.deletedAt === 'string' ? p.deletedAt : null,
                currentSeq,
              ),
            );
          } else if (entry.entityType === 'watch') {
            statements.push(
              env.DB.prepare(
                `INSERT INTO watches (user_id, id, film_id, watched_at, rating, format, watched_with, private_note, rewatch, created_at, updated_at, deleted_at, sync_seq)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(user_id, id) DO UPDATE SET
                   film_id = excluded.film_id,
                   watched_at = excluded.watched_at,
                   rating = excluded.rating,
                   format = excluded.format,
                   watched_with = excluded.watched_with,
                   private_note = excluded.private_note,
                   rewatch = excluded.rewatch,
                   updated_at = excluded.updated_at,
                   deleted_at = excluded.deleted_at,
                   sync_seq = excluded.sync_seq`,
              ).bind(
                claims.uid,
                String(p.id ?? entry.entityId),
                String(p.filmId ?? ''),
                String(p.watchedAt ?? new Date().toISOString()),
                typeof p.rating === 'number' ? p.rating : null,
                String(p.format ?? 'Streaming'),
                typeof p.watchedWith === 'string' ? p.watchedWith : null,
                typeof p.privateNote === 'string' ? p.privateNote : null,
                p.rewatch ? 1 : 0,
                String(p.createdAt ?? new Date().toISOString()),
                String(p.updatedAt ?? new Date().toISOString()),
                typeof p.deletedAt === 'string' ? p.deletedAt : null,
                currentSeq,
              ),
            );
          } else if (entry.entityType === 'list') {
            statements.push(
              env.DB.prepare(
                `INSERT INTO lists (user_id, id, name, description, created_at, updated_at, deleted_at, sync_seq)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(user_id, id) DO UPDATE SET
                   name = excluded.name,
                   description = excluded.description,
                   updated_at = excluded.updated_at,
                   deleted_at = excluded.deleted_at,
                   sync_seq = excluded.sync_seq`,
              ).bind(
                claims.uid,
                String(p.id ?? entry.entityId),
                String(p.name ?? 'List'),
                typeof p.description === 'string' ? p.description : null,
                String(p.createdAt ?? new Date().toISOString()),
                String(p.updatedAt ?? new Date().toISOString()),
                typeof p.deletedAt === 'string' ? p.deletedAt : null,
                currentSeq,
              ),
            );
          } else if (entry.entityType === 'settings') {
            statements.push(
              env.DB.prepare(
                `INSERT INTO settings (user_id, hero_heading, owner_name, updated_at)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT(user_id) DO UPDATE SET
                   hero_heading = excluded.hero_heading,
                   owner_name = excluded.owner_name,
                   updated_at = excluded.updated_at`,
              ).bind(
                claims.uid,
                String(p.heroHeading ?? 'OPIUM'),
                String(p.ownerName ?? claims.displayName),
                String(p.updatedAt ?? new Date().toISOString()),
              ),
            );
          }

          ackedIds.push(entry.id);
        }

        if (outbox.length > 0) {
          statements.push(
            env.DB.prepare(
              `INSERT INTO sync_state (user_id, seq) VALUES (?, ?)
               ON CONFLICT(user_id) DO UPDATE SET seq = excluded.seq`,
            ).bind(claims.uid, currentSeq),
          );
          // Execute in chunks of 80 inside D1 batch for sub-50ms cloud sync
          for (let i = 0; i < statements.length; i += 80) {
            await env.DB.batch(statements.slice(i, i + 80));
          }
        }

        return jsonResponse({
          ackedIds,
          latestSeq: currentSeq,
        });
      }
    }

    if (pathname === '/api/tmdb/movie' && request.method === 'GET') {
      if (!env.TMDB_TOKEN) {
        return jsonResponse({ error: 'TMDB_TOKEN is not configured.' }, 503);
      }
      const id = url.searchParams.get('id') ?? '';
      if (!/^\d+$/.test(id)) {
        return jsonResponse({ error: 'Invalid TMDB movie ID.' }, 400);
      }
      const tmdbRes = await fetch(
        `https://api.themoviedb.org/3/movie/${id}?append_to_response=credits,keywords`,
        {
          headers: {
            Authorization: `Bearer ${env.TMDB_TOKEN}`,
            Accept: 'application/json',
          },
        },
      );
      if (!tmdbRes.ok) {
        return jsonResponse({ error: 'TMDB details lookup failed.' }, tmdbRes.status);
      }
      const d = (await tmdbRes.json()) as {
        id?: number;
        title?: string;
        release_date?: string;
        original_language?: string;
        runtime?: number;
        overview?: string;
        poster_path?: string;
        backdrop_path?: string;
        belongs_to_collection?: { name?: string } | null;
        genres?: Array<{ name?: string }>;
        production_companies?: Array<{ name?: string }>;
        keywords?: { keywords?: Array<{ name?: string }> };
        credits?: {
          crew?: Array<{ job?: string; name?: string }>;
          cast?: Array<{ name?: string }>;
        };
      };
      const director = (d.credits?.crew ?? []).find((c) => c.job === 'Director')?.name;
      const actors = (d.credits?.cast ?? [])
        .slice(0, 4)
        .map((c) => c.name)
        .filter((n): n is string => Boolean(n));
      const keywords = (d.keywords?.keywords ?? [])
        .map((k) => k.name)
        .filter((k): k is string => Boolean(k));
      const companies = (d.production_companies ?? [])
        .map((c) => c.name ?? '')
        .join(' ')
        .toLowerCase();
      const rawCollection = d.belongs_to_collection?.name
        ? d.belongs_to_collection.name.replace(/\s+Collection$/i, '').trim()
        : undefined;
      const combinedText = `${d.title ?? ''} ${rawCollection ?? ''} ${d.overview ?? ''} ${keywords.join(' ')} ${companies}`.toLowerCase();
      let franchise = rawCollection;
      if (/\bmarvel studios\b|\bmarvel cinematic universe\b|\bavengers\b|\biron man\b|\bspider-man\b|\bguardians of the galaxy\b|\bcaptain america\b|\bthor\b|\bdoctor strange\b|\bblack panther\b|\bant-man\b/.test(combinedText) && /marvel/.test(companies + combinedText)) {
        franchise = 'MCU';
      } else if (/\bdc comics\b|\bdc studios\b|\bdc extended universe\b|\bjustice league\b|\baquaman\b|\bwonder woman\b|\bsuperman\b|\bshazam\b/.test(combinedText) || (/\bdc entertainment\b|\bwarner bros\b/.test(companies) && /\bbatman\b|\bsuperman\b|\bjoker\b|\bwonder woman\b|\bflash\b/.test(combinedText))) {
        franchise = /\bthe dark knight\b|\bbatman begins\b|\bthe dark knight rises\b/.test(combinedText) ? 'The Dark Knight Trilogy' : 'DC';
      } else if (/\bthe matrix\b/.test(combinedText)) {
        franchise = 'The Matrix Trilogy';
      }
      const devotional = /\b(devotional|bhakti|pilgrimage|spiritual awakening|mythology|saint|gospel|messiah|krishna|rama|ramayana|shiva|hanuman|venkateswara|annamayya|kannappa|ramadasu|shirdi sai|om namo|karthikeya|kantara)\b/.test(combinedText);
      return jsonResponse(
        {
          tmdbId: d.id ?? Number(id),
          title: d.title,
          year: d.release_date && d.release_date.length >= 4 ? Number(d.release_date.slice(0, 4)) : undefined,
          director,
          runtime: d.runtime || undefined,
          language: mapTmdbLanguage(d.original_language),
          actors,
          franchise,
          devotional,
          keywords,
          genres: (d.genres ?? []).map((g) => g.name).filter((g): g is string => Boolean(g)),
          synopsis: d.overview || undefined,
          posterPath: d.poster_path || undefined,
          backdropPath: d.backdrop_path || undefined,
        },
        200,
        { 'Cache-Control': 'public, max-age=86400' },
      );
    }

    if (pathname.startsWith('/api/tmdb/') && request.method === 'GET') {
      if (!env.TMDB_TOKEN) {
        return jsonResponse({ error: 'TMDB_TOKEN is not configured.' }, 503);
      }
      const query = url.searchParams.get('query') ?? '';
      const year = url.searchParams.get('year') ?? '';
      const tmdbUrl = new URL('https://api.themoviedb.org/3/search/movie');
      tmdbUrl.searchParams.set('query', query);
      if (year) tmdbUrl.searchParams.set('year', year);

      const tmdbRes = await fetch(tmdbUrl.toString(), {
        headers: {
          Authorization: `Bearer ${env.TMDB_TOKEN}`,
          Accept: 'application/json',
        },
      });
      return new Response(tmdbRes.body, {
        status: tmdbRes.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (pathname.startsWith('/api/poster/') && request.method === 'GET') {
      const subPath = pathname.slice('/api/poster/'.length);
      if (!POSTER_PATH_ALLOWLIST.test(subPath)) {
        return jsonResponse({ error: 'Invalid poster path.' }, 400);
      }
      const upstream = await fetch(`https://image.tmdb.org/t/p/${subPath}`);
      if (!upstream.ok) {
        return new Response('Poster unavailable', { status: upstream.status });
      }
      return new Response(upstream.body, {
        status: 200,
        headers: {
          'Content-Type': upstream.headers.get('Content-Type') ?? 'image/jpeg',
          'Cache-Control': 'public, max-age=2592000, immutable',
          'Access-Control-Allow-Origin': url.origin,
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
