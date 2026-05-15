import { getSessionUser } from '../../utils/authUser'
import { deleteFavoriteTrackForOwner } from '../../utils/favoriteTracksDb'
import { decrementLikesCount } from '../../utils/profileStatsDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'DELETE')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const id = Number.parseInt(String(getRouterParam(event, 'id') ?? ''), 10)
  if (!Number.isFinite(id) || id <= 0)
    throw createError({ statusCode: 400, statusMessage: 'Некорректный id' })

  const removed = await deleteFavoriteTrackForOwner(user.id, id)
  if (!removed)
    throw createError({ statusCode: 404, statusMessage: 'Трек не найден в избранном' })

  try {
    await decrementLikesCount(user.id)
  }
  catch (e) {
    console.error('[favorite-tracks.delete] decrementLikesCount', e)
  }

  return { ok: true }
})
