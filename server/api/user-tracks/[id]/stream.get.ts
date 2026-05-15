import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { getSessionUser } from '../../../utils/authUser'
import { getUserTrackForOwner, resolveStoredTrackPath } from '../../../utils/userTracksDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'GET')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const raw = getRouterParam(event, 'id')
  const id = Number.parseInt(String(raw), 10)
  if (!Number.isFinite(id) || id <= 0)
    throw createError({ statusCode: 400, statusMessage: 'Некорректный id' })

  const row = await getUserTrackForOwner(user.id, id)
  if (!row)
    throw createError({ statusCode: 404, statusMessage: 'Трек не найден' })

  const path = resolveStoredTrackPath(row.storageFilename)
  const st = await stat(path).catch(() => null)
  if (!st?.isFile())
    throw createError({ statusCode: 404, statusMessage: 'Файл недоступен' })

  setHeader(event, 'Content-Type', row.mime || 'application/octet-stream')
  setHeader(event, 'Content-Length', String(st.size))
  setHeader(event, 'Accept-Ranges', 'bytes')
  setHeader(event, 'Cache-Control', 'private, max-age=3600')
  return sendStream(event, createReadStream(path))
})
