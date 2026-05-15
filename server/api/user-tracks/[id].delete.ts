import { unlink } from 'node:fs/promises'
import { getSessionUser } from '../../utils/authUser'
import { decrementDownloadsCount } from '../../utils/profileStatsDb'
import { deleteUserTrackForOwner, resolveStoredTrackPath } from '../../utils/userTracksDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'DELETE')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const raw = getRouterParam(event, 'id')
  const id = Number.parseInt(String(raw), 10)
  if (!Number.isFinite(id) || id <= 0)
    throw createError({ statusCode: 400, statusMessage: 'Некорректный id' })

  const storageFilename = await deleteUserTrackForOwner(user.id, id)
  if (!storageFilename)
    throw createError({ statusCode: 404, statusMessage: 'Трек не найден' })

  try {
    await unlink(resolveStoredTrackPath(storageFilename))
  }
  catch {
    /* файл уже отсутствует — запись из БД всё равно удалена */
  }

  try {
    await decrementDownloadsCount(user.id)
  }
  catch (e) {
    console.error('[user-tracks.delete] decrementDownloadsCount', e)
  }

  return { ok: true }
})
