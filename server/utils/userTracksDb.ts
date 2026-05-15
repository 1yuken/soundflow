import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { UserTrackListItemDto } from '#shared/userTrack'
import { getPool } from './db'

export function userTracksStorageDir(): string {
  return join(process.cwd(), '.data', 'user-tracks')
}

export function resolveStoredTrackPath(storageFilename: string): string {
  return join(userTracksStorageDir(), storageFilename)
}

export async function listUserTracks(userId: string): Promise<UserTrackListItemDto[]> {
  const res = await getPool().query<{
    id: number
    title: string
    artist: string
    album: string
    duration_ms: number
    created_at: Date
  }>(
    `SELECT id, title, artist, album, duration_ms, created_at
     FROM user_tracks WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  )
  return res.rows.map(r => ({
    id: r.id,
    title: r.title,
    artist: r.artist,
    album: r.album,
    durationMs: Math.max(0, r.duration_ms | 0),
    createdAt: r.created_at.toISOString(),
  }))
}

export async function insertUserTrack(params: {
  userId: string
  title: string
  artist: string
  album: string
  durationMs: number
  mime: string
  fileSize: number
  storageFilename: string
}): Promise<number> {
  const res = await getPool().query<{ id: number }>(
    `INSERT INTO user_tracks
      (user_id, title, artist, album, duration_ms, mime, file_size, storage_filename)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      params.userId,
      params.title,
      params.artist,
      params.album,
      params.durationMs,
      params.mime,
      params.fileSize,
      params.storageFilename,
    ],
  )
  return res.rows[0]?.id ?? 0
}

export async function getUserTrackForOwner(
  userId: string,
  trackId: number,
): Promise<{ storageFilename: string; mime: string } | null> {
  const res = await getPool().query<{ storage_filename: string; mime: string }>(
    `SELECT storage_filename, mime FROM user_tracks WHERE id = $1 AND user_id = $2`,
    [trackId, userId],
  )
  const r = res.rows[0]
  if (!r)
    return null
  return { storageFilename: r.storage_filename, mime: r.mime }
}

/** Удаляет запись; возвращает имя файла в хранилище или null, если не найдено. */
export async function deleteUserTrackForOwner(
  userId: string,
  trackId: number,
): Promise<string | null> {
  const res = await getPool().query<{ storage_filename: string }>(
    `DELETE FROM user_tracks WHERE id = $1 AND user_id = $2 RETURNING storage_filename`,
    [trackId, userId],
  )
  return res.rows[0]?.storage_filename ?? null
}

export async function ensureUserTracksStorage(): Promise<void> {
  await mkdir(userTracksStorageDir(), { recursive: true })
}
