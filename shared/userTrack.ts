/** Элемент списка «Загрузки» (GET /api/user-tracks). */
export type UserTrackListItemDto = {
  id: number
  title: string
  artist: string
  album: string
  durationMs: number
  createdAt: string
}
