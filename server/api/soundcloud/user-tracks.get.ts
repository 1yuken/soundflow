/** Треки пользователя: `GET /users/:id/tracks` без `access=playable` (иначе у многих артистов пусто). При пустой выдаче — fallback `GET /tracks?user_id=`. */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rawId = typeof query.id === 'string' ? query.id.trim() : ''
  const id = Number.parseInt(rawId, 10)
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите числовой параметр id (user id)' })
  }

  const rawLimit = typeof query.limit === 'string' ? Number.parseInt(query.limit, 10) : 40
  const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 40

  const token = await getSoundcloudAccessToken()
  const headers = soundcloudAuthHeaders(token)

  const url = new URL(`https://api.soundcloud.com/users/${id}/tracks`)
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('linked_partitioning', 'true')

  try {
    const data = await $fetch<unknown>(url.toString(), {
      headers,
    })
    let collection = soundcloudExtractTrackList(data)
    if (!collection.length) {
      try {
        const fb = new URL('https://api.soundcloud.com/tracks')
        fb.searchParams.set('user_id', String(id))
        fb.searchParams.set('limit', String(limit))
        fb.searchParams.set('linked_partitioning', 'true')
        const data2 = await $fetch<unknown>(fb.toString(), { headers })
        collection = soundcloudExtractTrackList(data2)
      }
      catch {
        collection = []
      }
    }
    return { collection }
  }
  catch (e: unknown) {
    const err = e as { statusCode?: number, data?: { errors?: { detail?: string }[] }, message?: string }
    const msg
      = err.data?.errors?.[0]?.detail
        ?? (typeof err.message === 'string' ? err.message : undefined)
        ?? 'SoundCloud user tracks error'
    const code = typeof err.statusCode === 'number' ? err.statusCode : 502
    throw createError({ statusCode: code >= 400 && code < 600 ? code : 502, statusMessage: msg })
  }
})
