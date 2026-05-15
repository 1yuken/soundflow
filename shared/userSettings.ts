/** Ответ GET/PUT `/api/settings` */
export type UserSettingsDto = {
  avatarDataUrl: string | null
  backgroundDataUrl: string | null
  /** Текст блока «О себе» на странице профиля */
  profileBio: string | null
  /** 0 — превосходный, 1 — оптимальный, 2 — экономичный */
  soundMode: number
  /** 0…1 */
  volume: number
}
