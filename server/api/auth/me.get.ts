import { getSessionUser, toPublicUser } from '../../utils/authUser'

export default defineEventHandler(async (event) => {
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })
  return { user: toPublicUser(user) }
})
