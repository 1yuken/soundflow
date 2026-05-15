/** Ответ GET/POST `/api/profile/stats` и после record-listen */
export type ProfileStatsDto = {
  likesCount: number
  listenSeconds: number
  tracksMonth: number
  playlistsCount: number
  downloadsCount: number
  streakDays: number
  /** Секунды по дням недели с понедельника (UTC), для графика */
  weekSeconds: number[]
}
