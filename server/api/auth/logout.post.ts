import { clearSessionCookie } from '../../utils/authToken'

export default defineEventHandler((event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  clearSessionCookie(event)
  return { ok: true }
})
