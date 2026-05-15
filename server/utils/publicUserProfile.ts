import type { PublicUserProfileDto } from '#shared/userProfile'
import { getProfileStatsDto } from './profileStatsDb'
import { getUserSettings } from './userSettingsDb'
import { findUserById } from './usersDb'

export async function getPublicUserProfile(userId: string): Promise<PublicUserProfileDto | null> {
  const user = await findUserById(userId)
  if (!user)
    return null

  const [settings, stats] = await Promise.all([
    getUserSettings(user.id),
    getProfileStatsDto(user.id),
  ])

  return {
    id: user.id,
    displayName: user.displayName,
    createdAt: user.createdAt,
    profileBio: settings.profileBio,
    avatarDataUrl: settings.avatarDataUrl,
    stats,
  }
}
