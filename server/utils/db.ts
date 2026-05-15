import { Pool } from 'pg'

let pool: Pool | null = null
let schemaPromise: Promise<void> | null = null

function resolveDatabaseUrl(): string {
  const config = useRuntimeConfig()
  const fromConfig = typeof config.databaseUrl === 'string' ? config.databaseUrl.trim() : ''
  const fromEnv = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL ?? '').trim()
  let url = fromConfig || fromEnv
  if (!url && import.meta.dev)
    url = 'postgresql://soundflow:soundflow@localhost:5432/soundflow'
  if (!url) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Задайте DATABASE_URL или NUXT_DATABASE_URL (PostgreSQL).',
    })
  }
  return url
}

export function getPool(): Pool {
  if (!pool)
    pool = new Pool({ connectionString: resolveDatabaseUrl() })
  return pool
}

function isDbConnectionError(e: unknown): boolean {
  if (!e || typeof e !== 'object')
    return false
  const any = e as { code?: string, errors?: unknown[] }
  const code = any.code
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || code === 'ECONNRESET')
    return true
  if (Array.isArray(any.errors))
    return any.errors.some(err => isDbConnectionError(err))
  return false
}

/** Превращает ECONNREFUSED и т.п. в 503 с понятным текстом для UI. */
export function rethrowDbConnectionError(e: unknown): never {
  if (isDbConnectionError(e)) {
    throw createError({
      statusCode: 503,
      statusMessage: 'База данных недоступна. Запустите Docker Desktop, затем в папке проекта: docker compose up -d',
    })
  }
  throw e
}

export async function ensureDbSchema(): Promise<void> {
  schemaPromise ??= getPool()
    .query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_stats (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        likes_count INTEGER NOT NULL DEFAULT 0,
        listen_seconds BIGINT NOT NULL DEFAULT 0,
        tracks_month INTEGER NOT NULL DEFAULT 0,
        tracks_month_key TEXT NOT NULL DEFAULT '',
        playlists_count INTEGER NOT NULL DEFAULT 0,
        downloads_count INTEGER NOT NULL DEFAULT 0,
        streak_days INTEGER NOT NULL DEFAULT 0,
        last_listen_date DATE,
        week_key TEXT NOT NULL DEFAULT '',
        week_seconds JSONB NOT NULL DEFAULT '[0,0,0,0,0,0,0]'::jsonb
      );

      CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        avatar_data_url TEXT,
        background_data_url TEXT,
        profile_bio TEXT,
        sound_mode SMALLINT NOT NULL DEFAULT 1,
        player_volume REAL NOT NULL DEFAULT 1
      );

      ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS profile_bio TEXT;

      CREATE TABLE IF NOT EXISTS user_tracks (
        id SERIAL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        mime TEXT NOT NULL,
        file_size BIGINT NOT NULL,
        storage_filename TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_user_tracks_user_created ON user_tracks (user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS user_favorite_tracks (
        id SERIAL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        soundcloud_track_id BIGINT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT NOT NULL DEFAULT '',
        permalink_url TEXT NOT NULL,
        cover TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        genre TEXT NOT NULL DEFAULT '',
        playback_count INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, soundcloud_track_id)
      );
      CREATE INDEX IF NOT EXISTS idx_user_favorite_tracks_user_created
        ON user_favorite_tracks (user_id, created_at DESC);
    `)
    .then(() => {})
  await schemaPromise
}
