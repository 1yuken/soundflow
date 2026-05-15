import type { ProfileStatsDto } from './profileStats'

/** Ответ GET `/api/users/:id` — публичный профиль по id пользователя */
export type PublicUserProfileDto = {
  id: string
  displayName: string
  createdAt: string
  profileBio: string | null
  avatarDataUrl: string | null
  stats: ProfileStatsDto
}
