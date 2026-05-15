/** Один трек по id (официальный API + OAuth). */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rawId = typeof query.id === 'string' ? query.id.trim() : ''
  const id = Number.parseInt(rawId, 10)
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите числовой параметр id' })
  }

  const token = await getSoundcloudAccessToken()
  const url = `https://api.soundcloud.com/tracks/${id}`

  try {
    return await $fetch(url.toString(), {
      headers: soundcloudAuthHeaders(token),
    })
  }
  catch (e: unknown) {
    const err = e as { statusCode?: number, message?: string }
    throw createError({
      statusCode: typeof err.statusCode === 'number' ? err.statusCode : 502,
      statusMessage: err.message ?? 'SoundCloud track error',
    })
  }
})
