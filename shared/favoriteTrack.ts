/** Элемент списка «Мне нравится» (GET /api/favorite-tracks). */
export type FavoriteTrackDto = {
  /** Внутренний id строки в БД (для DELETE). */
  id: number
  soundcloudTrackId: number
  title: string
  artist: string
  album: string
  permalinkUrl: string
  cover: string
  durationMs: number
  genre?: string
  playbackCount?: number
  createdAt: string
}

/** Тело POST /api/favorite-tracks */
export type AddFavoriteTrackBody = {
  soundcloudTrackId: number
  title: string
  artist: string
  album?: string
  permalinkUrl: string
  cover?: string
  durationMs?: number
  genre?: string
  playbackCount?: number
}
