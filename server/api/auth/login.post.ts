import { compareSync } from 'bcryptjs'
import { findUserByEmail } from '../../utils/usersDb'
import { createSessionToken, setSessionCookie } from '../../utils/authToken'
import { toPublicUser } from '../../utils/authUser'

const SESSION_REMEMBER = 60 * 60 * 24 * 90 // 90 дней
const SESSION_DEFAULT = 60 * 60 * 24 * 14 // 14 дней

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })

  const body = await readBody<Record<string, unknown>>(event).catch(() => ({}))
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const rememberMe = Boolean(body.rememberMe)

  if (!email || !password)
    throw createError({ statusCode: 400, statusMessage: 'Укажите email и пароль' })

  const user = await findUserByEmail(email)
  if (!user || !compareSync(password, user.passwordHash))
    throw createError({ statusCode: 401, statusMessage: 'Неверный email или пароль' })

  const maxAge = rememberMe ? SESSION_REMEMBER : SESSION_DEFAULT
  const token = createSessionToken(user.id, maxAge)
  setSessionCookie(event, token, maxAge)

  return { user: toPublicUser(user) }
})
