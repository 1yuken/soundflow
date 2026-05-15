import type { AddFavoriteTrackBody } from '#shared/favoriteTrack'
import { getSessionUser } from '../utils/authUser'
import { insertFavoriteTrack } from '../utils/favoriteTracksDb'
import { incrementLikesCount } from '../utils/profileStatsDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const body = await readBody<AddFavoriteTrackBody>(event).catch(() => ({} as AddFavoriteTrackBody))
  const { item, inserted } = await insertFavoriteTrack(user.id, body)

  if (inserted) {
    try {
      await incrementLikesCount(user.id)
    }
    catch (e) {
      console.error('[favorite-tracks.post] incrementLikesCount', e)
    }
  }

  return item
})
