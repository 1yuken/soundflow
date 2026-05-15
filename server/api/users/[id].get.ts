import { getPublicUserProfile } from '../../utils/publicUserProfile'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')?.trim()
  if (!id)
    throw createError({ statusCode: 400, statusMessage: 'Не указан id пользователя' })

  const profile = await getPublicUserProfile(id)
  if (!profile)
    throw createError({ statusCode: 404, statusMessage: 'Пользователь не найден' })

  return profile
})
