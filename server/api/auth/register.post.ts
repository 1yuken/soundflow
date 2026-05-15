import { randomUUID } from 'node:crypto'
import { hashSync } from 'bcryptjs'
import type { AuthUserRecord } from '../../utils/authTypes'
import { findUserByEmail, insertUser } from '../../utils/usersDb'
import { createSessionToken, setSessionCookie } from '../../utils/authToken'
import { toPublicUser } from '../../utils/authUser'

const SESSION_MAX_AGE = 60 * 60 * 24 * 30 // 30 дней

function normalizeEmail(email: unknown): string | null {
  if (typeof email !== 'string')
    return null
  const t = email.trim().toLowerCase()
  if (!t || t.length > 254)
    return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t))
    return null
  return t
}

function normalizePassword(password: unknown): string | null {
  if (typeof password !== 'string')
    return null
  if (password.length < 8 || password.length > 128)
    return null
  return password
}

function normalizeDisplayName(name: unknown): string | null {
  if (typeof name !== 'string')
    return null
  const t = name.trim()
  if (!t || t.length > 64)
    return null
  return t
}

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })

  const body = await readBody<Record<string, unknown>>(event).catch(() => ({}))
  const email = normalizeEmail(body.email)
  const password = normalizePassword(body.password)
  const displayName = normalizeDisplayName(body.displayName)

  if (!email)
    throw createError({ statusCode: 400, statusMessage: 'Укажите корректный email' })
  if (!password)
    throw createError({ statusCode: 400, statusMessage: 'Пароль: от 8 до 128 символов' })
  if (!displayName)
    throw createError({ statusCode: 400, statusMessage: 'Укажите имя или никнейм (до 64 символов)' })

  const existing = await findUserByEmail(email)
  if (existing)
    throw createError({ statusCode: 409, statusMessage: 'Этот email уже зарегистрирован' })

  const user: AuthUserRecord = {
    id: randomUUID(),
    email,
    displayName,
    passwordHash: hashSync(password, 12),
    createdAt: new Date().toISOString(),
  }

  await insertUser(user)

  const token = createSessionToken(user.id, SESSION_MAX_AGE)
  setSessionCookie(event, token, SESSION_MAX_AGE)

  return { user: toPublicUser(user) }
})
