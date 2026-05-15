/** OAuth client_credentials + кэш токена (reuse, см. лимиты SoundCloud). */

type TokenResponse = {
  access_token?: string
  expires_in?: number
}

let cached: { token: string, expiresAtMs: number } | null = null
let inflight: Promise<string> | null = null

const SKEW_MS = 60_000

export async function getSoundcloudAccessToken(): Promise<string> {
  const config = useRuntimeConfig()
  const clientId = config.soundcloudClientId?.trim()
  const clientSecret = config.soundcloudClientSecret?.trim()
  if (!clientId || !clientSecret) {
    throw createError({
      statusCode: 500,
      statusMessage:
        'Для SoundCloud API нужны NUXT_SOUNDCLOUD_CLIENT_ID и NUXT_SOUNDCLOUD_CLIENT_SECRET (client credentials).',
    })
  }

  if (cached && cached.expiresAtMs > Date.now())
    return cached.token

  if (inflight)
    return inflight

  inflight = (async () => {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
    try {
      const res = await $fetch<TokenResponse>('https://secure.soundcloud.com/oauth/token', {
        method: 'POST',
        headers: {
          accept: 'application/json; charset=utf-8',
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basic}`,
        },
        body: new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      })
      const token = typeof res.access_token === 'string' ? res.access_token : ''
      if (!token) {
        throw createError({
          statusCode: 502,
          statusMessage: 'SoundCloud: в ответе oauth/token нет access_token',
        })
      }
      const expiresIn = typeof res.expires_in === 'number' && res.expires_in > 0 ? res.expires_in : 3600
      cached = {
        token,
        expiresAtMs: Date.now() + expiresIn * 1000 - SKEW_MS,
      }
      return token
    }
    catch (e: unknown) {
      const err = e as { statusCode?: number, statusMessage?: string, data?: unknown, message?: string }
      const msg
        = err.statusMessage
          ?? err.message
          ?? 'SoundCloud oauth/token error'
      const code = typeof err.statusCode === 'number' ? err.statusCode : 502
      throw createError({
        statusCode: code >= 400 && code < 600 ? code : 502,
        statusMessage: msg,
      })
    }
    finally {
      inflight = null
    }
  })()

  return inflight
}

export function soundcloudAuthHeaders(token: string) {
  return {
    accept: 'application/json; charset=utf-8',
    Authorization: `OAuth ${token}`,
  } as const
}

/** Приводит ответ GET /tracks к массиву объектов (linked_partitioning и др.). */
export function soundcloudExtractTrackList(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data))
    return data as Record<string, unknown>[]
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>
    if (Array.isArray(o.collection))
      return o.collection as Record<string, unknown>[]
    if (Array.isArray(o.tracks))
      return o.tracks as Record<string, unknown>[]
  }
  return []
}

/** Коллекция из ответов `GET /users`, `GET /users/:id/tracks` и т.п. */
export function soundcloudExtractCollection(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data))
    return data as Record<string, unknown>[]
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>
    if (Array.isArray(o.collection))
      return o.collection as Record<string, unknown>[]
  }
  return []
}
