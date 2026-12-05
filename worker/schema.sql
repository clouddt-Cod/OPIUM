-- Multi-user D1 Schema for OPIUM ($0/month Cloudflare Workers + D1)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username);

CREATE TABLE IF NOT EXISTS films (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  tmdb_id INTEGER,
  media_type TEXT NOT NULL DEFAULT 'movie',
  season_number INTEGER,
  season_name TEXT,
  episode_count INTEGER,
  episode_runtime INTEGER,
  title TEXT NOT NULL,
  year INTEGER,
  director TEXT,
  runtime INTEGER,
  poster_path TEXT,
  backdrop_path TEXT,
  tagline TEXT,
  genres_json TEXT NOT NULL DEFAULT '[]',
  language TEXT,
  actors_json TEXT NOT NULL DEFAULT '[]',
  franchise TEXT,
  devotional INTEGER NOT NULL DEFAULT 0,
  spine_color TEXT NOT NULL,
  spine_ink TEXT,
  status TEXT NOT NULL DEFAULT 'watched',
  favorite INTEGER NOT NULL DEFAULT 0,
  list_ids_json TEXT NOT NULL DEFAULT '[]',
  synopsis TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_seq INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_films_user_seq ON films (user_id, sync_seq);

CREATE TABLE IF NOT EXISTS watches (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  film_id TEXT NOT NULL,
  watched_at TEXT NOT NULL,
  rating REAL,
  format TEXT NOT NULL DEFAULT 'Streaming',
  watched_with TEXT,
  private_note TEXT,
  rewatch INTEGER NOT NULL DEFAULT 0,
  season_number INTEGER,
  season_label TEXT,
  episodes_watched INTEGER,
  episode_range TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_seq INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_watches_user_seq ON watches (user_id, sync_seq);

CREATE TABLE IF NOT EXISTS lists (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_seq INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT PRIMARY KEY,
  hero_heading TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  user_id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL DEFAULT 0
);
