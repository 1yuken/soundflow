import type { UserSettingsDto } from '#shared/userSettings'
import { getSessionUser } from '../utils/authUser'
import { updateUserSettings } from '../utils/userSettingsDb'

const MAX_DATA_URL = 2_400_000
const MAX_PROFILE_BIO = 2000

function isDataImageUrl(s: string): boolean {
  return /^data:image\/(jpeg|jpg|png|gif|webp);base64,/i.test(s)
}

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'PUT')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })

  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const body = await readBody<Record<string, unknown>>(event).catch(() => ({}))
  const patch: Partial<UserSettingsDto> = {}

  if ('avatarDataUrl' in body) {
    const v = body.avatarDataUrl
    if (v === null)
      patch.avatarDataUrl = null
    else if (typeof v === 'string') {
      const t = v.trim()
      if (t.length === 0)
        patch.avatarDataUrl = null
      else if (!isDataImageUrl(t) || t.length > MAX_DATA_URL)
        throw createError({ statusCode: 400, statusMessage: 'Некорректное изображение аватара' })
      else
        patch.avatarDataUrl = t
    }
  }

  if ('backgroundDataUrl' in body) {
    const v = body.backgroundDataUrl
    if (v === null)
      patch.backgroundDataUrl = null
    else if (typeof v === 'string') {
      const t = v.trim()
      if (t.length === 0)
        patch.backgroundDataUrl = null
      else if (!isDataImageUrl(t) || t.length > MAX_DATA_URL)
        throw createError({ statusCode: 400, statusMessage: 'Некорректное изображение фона' })
      else
        patch.backgroundDataUrl = t
    }
  }

  if ('profileBio' in body) {
    const v = body.profileBio
    if (v === null)
      patch.profileBio = null
    else if (typeof v === 'string') {
      const t = v.trim()
      if (t.length === 0)
        patch.profileBio = null
      else if (t.length > MAX_PROFILE_BIO)
        throw createError({ statusCode: 400, statusMessage: `Описание: не более ${MAX_PROFILE_BIO} символов` })
      else
        patch.profileBio = t
    }
    else {
      throw createError({ statusCode: 400, statusMessage: 'Некорректное описание профиля' })
    }
  }

  if ('soundMode' in body) {
    const n = typeof body.soundMode === 'number' ? body.soundMode : Number(body.soundMode)
    if (!Number.isInteger(n) || n < 0 || n > 2)
      throw createError({ statusCode: 400, statusMessage: 'soundMode: 0…2' })
    patch.soundMode = n
  }

  if ('volume' in body) {
    const n = typeof body.volume === 'number' ? body.volume : Number(body.volume)
    if (!Number.isFinite(n) || n < 0 || n > 1)
      throw createError({ statusCode: 400, statusMessage: 'volume: 0…1' })
    patch.volume = n
  }

  if (Object.keys(patch).length === 0)
    throw createError({ statusCode: 400, statusMessage: 'Пустое тело запроса' })

  return updateUserSettings(user.id, patch)
})
