import type { AuthUserRecord } from './authTypes'
import { getPool, rethrowDbConnectionError } from './db'

type UserRow = {
  id: string
  email: string
  display_name: string
  password_hash: string
  created_at: Date | string
}

function rowToUser(r: UserRow): AuthUserRecord {
  return {
    id: r.id,
    email: r.email,
    displayName: r.display_name,
    passwordHash: r.password_hash,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }
}

export async function findUserByEmail(email: string): Promise<AuthUserRecord | null> {
  const norm = email.trim().toLowerCase()
  try {
    const res = await getPool().query<UserRow>(
      `SELECT id, email, display_name, password_hash, created_at
       FROM users WHERE email = $1 LIMIT 1`,
      [norm],
    )
    if (res.rows.length === 0)
      return null
    return rowToUser(res.rows[0]!)
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}

export async function findUserById(id: string): Promise<AuthUserRecord | null> {
  try {
    const res = await getPool().query<UserRow>(
      `SELECT id, email, display_name, password_hash, created_at
       FROM users WHERE id = $1 LIMIT 1`,
      [id],
    )
    if (res.rows.length === 0)
      return null
    return rowToUser(res.rows[0]!)
  }
  catch (e) {
    rethrowDbConnectionError(e)
  }
}

export async function insertUser(user: AuthUserRecord): Promise<void> {
  try {
    await getPool().query(
      `INSERT INTO users (id, email, display_name, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz)`,
      [user.id, user.email, user.displayName, user.passwordHash, user.createdAt],
    )
  }
  catch (e: unknown) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code: string }).code === '23505') {
      throw createError({ statusCode: 409, statusMessage: 'Этот email уже зарегистрирован' })
    }
    rethrowDbConnectionError(e)
  }
}
