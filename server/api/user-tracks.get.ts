import { getSessionUser } from '../utils/authUser'
import { listUserTracks } from '../utils/userTracksDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'GET')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })
  return listUserTracks(user.id)
})
