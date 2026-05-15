/**
 * Поиск пользователей (артистов) — `GET /users?q=…` (OAuth client_credentials).
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const q = typeof query.q === 'string' ? query.q.trim() : ''
  if (!q) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите параметр q' })
  }

  const rawLimit = typeof query.limit === 'string' ? Number.parseInt(query.limit, 10) : 20
  const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 20

  const token = await getSoundcloudAccessToken()

  const url = new URL('https://api.soundcloud.com/users')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('linked_partitioning', 'true')

  try {
    const data = await $fetch<unknown>(url.toString(), {
      headers: soundcloudAuthHeaders(token),
    })
    const collection = soundcloudExtractCollection(data)
    return { collection }
  }
  catch (e: unknown) {
    const err = e as { statusCode?: number, data?: { errors?: { detail?: string }[] }, message?: string }
    const msg
      = err.data?.errors?.[0]?.detail
        ?? (typeof err.message === 'string' ? err.message : undefined)
        ?? 'SoundCloud users search error'
    const code = typeof err.statusCode === 'number' ? err.statusCode : 502
    throw createError({ statusCode: code >= 400 && code < 600 ? code : 502, statusMessage: msg })
  }
})
