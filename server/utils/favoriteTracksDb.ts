import type { AddFavoriteTrackBody, FavoriteTrackDto } from '#shared/favoriteTrack'
import { getPool, rethrowDbConnectionError } from './db'

function sanitizeText(s: string, max: number): string {
  const t = s.trim().replace(/\s+/g, ' ')
  return t.length > max ? t.slice(0, max) : t
}

type FavoriteRow = {
  id: number
  soundcloud_track_id: string | number
  title: string
  artist: string
  album: string
  permalink_url: string
  cover: string
  duration_ms: number
  genre: string | null
  playback_count: number | null
  created_at: Date
}

function rowToDto(r: FavoriteRow): FavoriteTrackDto {
  const durationMs = Math.max(0, r.duration_ms | 0)
  const playbackCount = r.playback_count != null ? Math.max(0, r.playback_count | 0) : undefined
  return {
    id: r.id,
    soundcloudTrackId: Number(r.soundcloud_track_id),
    title: r.title,
    artist: r.artist,
    album: r.album || '',
    permalinkUrl: r.permalink_url,
    cover: r.cover || '',
    durationMs,
    genre: r.genre?.trim() || undefined,
    playbackCount,
    createdAt: r.created_at.toISOString(),
  }
}

export async function listFavoriteTracks(userId: string): Promise<FavoriteTrackDto[]> {
  try {
    const res = await getPool().query<FavoriteRow>(
      `SELECT id, soundcloud_track_id, title, artist, album, permalink_url, cover,
              duration_ms, genre, playback_count, created_at
       FROM user_favorite_tracks
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId],
    )
    return res.rows.map(rowToDto)
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}

async function findFavoriteBySoundcloudId(
  userId: string,
  soundcloudTrackId: number,
): Promise<FavoriteTrackDto | null> {
  const res = await getPool().query<FavoriteRow>(
    `SELECT id, soundcloud_track_id, title, artist, album, permalink_url, cover,
            duration_ms, genre, playback_count, created_at
     FROM user_favorite_tracks
     WHERE user_id = $1 AND soundcloud_track_id = $2
     LIMIT 1`,
    [userId, soundcloudTrackId],
  )
  const row = res.rows[0]
  return row ? rowToDto(row) : null
}

export async function insertFavoriteTrack(
  userId: string,
  body: AddFavoriteTrackBody,
): Promise<{ item: FavoriteTrackDto, inserted: boolean }> {
  const soundcloudTrackId = Math.floor(Number(body.soundcloudTrackId))
  if (!Number.isFinite(soundcloudTrackId) || soundcloudTrackId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Некорректный id трека' })
  }
  const permalinkUrl = typeof body.permalinkUrl === 'string' ? body.permalinkUrl.trim() : ''
  if (!permalinkUrl) {
    throw createError({ statusCode: 400, statusMessage: 'Нужна ссылка на трек (permalinkUrl)' })
  }
  const title = sanitizeText(body.title || 'Трек', 500) || 'Трек'
  const artist = sanitizeText(body.artist || '—', 300) || '—'
  const album = sanitizeText(body.album || '', 300)
  const cover = typeof body.cover === 'string' ? body.cover.trim().slice(0, 2048) : ''
  const durationMs = Math.max(0, Math.floor(Number(body.durationMs) || 0))
  const genre = typeof body.genre === 'string' ? sanitizeText(body.genre, 200) : ''
  const playbackCount = body.playbackCount != null && Number.isFinite(body.playbackCount)
    ? Math.max(0, Math.floor(body.playbackCount))
    : null

  try {
    const existing = await findFavoriteBySoundcloudId(userId, soundcloudTrackId)
    if (existing) {
      const updateRes = await getPool().query<FavoriteRow>(
        `UPDATE user_favorite_tracks
         SET title = $3,
             artist = $4,
             album = $5,
             permalink_url = $6,
             cover = $7,
             duration_ms = $8,
             genre = $9,
             playback_count = $10
         WHERE user_id = $1 AND soundcloud_track_id = $2
         RETURNING id, soundcloud_track_id, title, artist, album, permalink_url, cover,
                   duration_ms, genre, playback_count, created_at`,
        [
          userId,
          soundcloudTrackId,
          title,
          artist,
          album,
          permalinkUrl,
          cover,
          durationMs,
          genre,
          playbackCount,
        ],
      )
      const row = updateRes.rows[0]
      if (!row)
        throw createError({ statusCode: 500, statusMessage: 'Не удалось обновить избранное' })
      return { item: rowToDto(row), inserted: false }
    }

    const insertRes = await getPool().query<FavoriteRow>(
      `INSERT INTO user_favorite_tracks
        (user_id, soundcloud_track_id, title, artist, album, permalink_url, cover,
         duration_ms, genre, playback_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, soundcloud_track_id, title, artist, album, permalink_url, cover,
                 duration_ms, genre, playback_count, created_at`,
      [
        userId,
        soundcloudTrackId,
        title,
        artist,
        album,
        permalinkUrl,
        cover,
        durationMs,
        genre,
        playbackCount,
      ],
    )
    if (insertRes.rows[0])
      return { item: rowToDto(insertRes.rows[0]!), inserted: true }

    throw createError({ statusCode: 500, statusMessage: 'Не удалось сохранить в избранное' })
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}

/** Удаляет по внутреннему id строки; true — удалено. */
export async function deleteFavoriteTrackForOwner(
  userId: string,
  rowId: number,
): Promise<boolean> {
  try {
    const res = await getPool().query(
      `DELETE FROM user_favorite_tracks WHERE id = $1 AND user_id = $2`,
      [rowId, userId],
    )
    return (res.rowCount ?? 0) > 0
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}

export async function deleteFavoriteBySoundcloudId(
  userId: string,
  soundcloudTrackId: number,
): Promise<boolean> {
  try {
    const res = await getPool().query(
      `DELETE FROM user_favorite_tracks WHERE user_id = $1 AND soundcloud_track_id = $2`,
      [userId, soundcloudTrackId],
    )
    return (res.rowCount ?? 0) > 0
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}
