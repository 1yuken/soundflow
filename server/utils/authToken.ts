import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { getCookie, setCookie, deleteCookie } from 'h3'
import { getAuthSessionSecret } from './authSecret'

const COOKIE_NAME = 'soundflow_session'

type SessionPayload = {
  sub: string
  exp: number
}

function encode(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

function decode(token: string, secret: string): SessionPayload | null {
  const i = token.lastIndexOf('.')
  if (i <= 0)
    return null
  const body = token.slice(0, i)
  const sig = token.slice(i + 1)
  const expected = createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b))
    return null
  try {
    const json = Buffer.from(body, 'base64url').toString('utf8')
    return JSON.parse(json) as SessionPayload
  }
  catch {
    return null
  }
}

export function createSessionToken(userId: string, maxAgeSec: number): string {
  const secret = getAuthSessionSecret()
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec
  return encode({ sub: userId, exp }, secret)
}

export function verifySessionToken(token: string): SessionPayload | null {
  const secret = getAuthSessionSecret()
  const payload = decode(token, secret)
  if (!payload?.sub || typeof payload.exp !== 'number')
    return null
  if (payload.exp < Math.floor(Date.now() / 1000))
    return null
  return payload
}

export function setSessionCookie(event: H3Event, token: string, maxAgeSec: number) {
  setCookie(event, COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSec,
  })
}

export function clearSessionCookie(event: H3Event) {
  deleteCookie(event, COOKIE_NAME, { path: '/' })
}

export function readSessionToken(event: H3Event): string | null {
  const raw = getCookie(event, COOKIE_NAME)
  return typeof raw === 'string' && raw.length > 0 ? raw : null
}
