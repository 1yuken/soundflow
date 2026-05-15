import type { H3Event } from 'h3'
import type { AuthUserPublic, AuthUserRecord } from './authTypes'
import { findUserById } from './usersDb'
import { readSessionToken, verifySessionToken } from './authToken'

export function toPublicUser(u: AuthUserRecord): AuthUserPublic {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    createdAt: u.createdAt,
  }
}

export async function getSessionUser(event: H3Event): Promise<AuthUserRecord | null> {
  const token = readSessionToken(event)
  if (!token)
    return null
  const payload = verifySessionToken(token)
  if (!payload)
    return null
  return findUserById(payload.sub)
}
