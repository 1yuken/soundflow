import type { UserSettingsDto } from '#shared/userSettings'
import { getPool } from './db'

const DEFAULTS: UserSettingsDto = {
  avatarDataUrl: null,
  backgroundDataUrl: null,
  profileBio: null,
  soundMode: 1,
  volume: 1,
}

function rowToDto(r: {
  avatar_data_url: string | null
  background_data_url: string | null
  profile_bio: string | null
  sound_mode: number
  player_volume: unknown
}): UserSettingsDto {
  const vol = typeof r.player_volume === 'number' ? r.player_volume : Number(r.player_volume)
  const bio = r.profile_bio?.trim() || null
  return {
    avatarDataUrl: r.avatar_data_url?.trim() || null,
    backgroundDataUrl: r.background_data_url?.trim() || null,
    profileBio: bio,
    soundMode: Math.min(2, Math.max(0, Math.floor(r.sound_mode))),
    volume: Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 1,
  }
}

export async function ensureUserSettingsRow(userId: string): Promise<void> {
  await getPool().query(
    `INSERT INTO user_settings (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  )
}

export async function getUserSettings(userId: string): Promise<UserSettingsDto> {
  await ensureUserSettingsRow(userId)
  const res = await getPool().query<{
    avatar_data_url: string | null
    background_data_url: string | null
    profile_bio: string | null
    sound_mode: number
    player_volume: unknown
  }>(
    `SELECT avatar_data_url, background_data_url, profile_bio, sound_mode, player_volume
     FROM user_settings WHERE user_id = $1`,
    [userId],
  )
  const r = res.rows[0]
  if (!r)
    return { ...DEFAULTS }
  return rowToDto(r)
}

export async function updateUserSettings(userId: string, patch: Partial<UserSettingsDto>): Promise<UserSettingsDto> {
  const cur = await getUserSettings(userId)
  const next: UserSettingsDto = {
    avatarDataUrl: patch.avatarDataUrl !== undefined ? patch.avatarDataUrl : cur.avatarDataUrl,
    backgroundDataUrl: patch.backgroundDataUrl !== undefined ? patch.backgroundDataUrl : cur.backgroundDataUrl,
    profileBio: patch.profileBio !== undefined ? patch.profileBio : cur.profileBio,
    soundMode: patch.soundMode !== undefined ? patch.soundMode : cur.soundMode,
    volume: patch.volume !== undefined ? patch.volume : cur.volume,
  }

  await getPool().query(
    `UPDATE user_settings SET
      avatar_data_url = $2,
      background_data_url = $3,
      profile_bio = $4,
      sound_mode = $5,
      player_volume = $6
     WHERE user_id = $1`,
    [
      userId,
      next.avatarDataUrl,
      next.backgroundDataUrl,
      next.profileBio,
      next.soundMode,
      next.volume,
    ],
  )
  return next
}
