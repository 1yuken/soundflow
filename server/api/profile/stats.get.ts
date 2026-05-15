import { getSessionUser } from '../../utils/authUser'
import { getProfileStatsDto } from '../../utils/profileStatsDb'

export default defineEventHandler(async (event) => {
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })
  return getProfileStatsDto(user.id)
})
