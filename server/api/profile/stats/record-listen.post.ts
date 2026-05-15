import { getSessionUser } from '../../../utils/authUser'
import { recordListenSeconds } from '../../../utils/profileStatsDb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })

  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  const body = await readBody<{ seconds?: unknown }>(event).catch(() => ({}))
  const sec = typeof body.seconds === 'number' ? body.seconds : Number(body.seconds)
  if (!Number.isFinite(sec) || sec < 0)
    throw createError({ statusCode: 400, statusMessage: 'Укажите seconds' })

  return recordListenSeconds(user.id, sec)
})
