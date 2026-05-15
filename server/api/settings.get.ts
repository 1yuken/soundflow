import { getSessionUser } from '../utils/authUser'
import { getUserSettings } from '../utils/userSettingsDb'

export default defineEventHandler(async (event) => {
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })
  return getUserSettings(user.id)
})
