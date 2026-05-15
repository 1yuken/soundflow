/** Профиль пользователя по id (`GET /users/:id`). */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rawId = typeof query.id === 'string' ? query.id.trim() : ''
  const id = Number.parseInt(rawId, 10)
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите числовой параметр id' })
  }

  const token = await getSoundcloudAccessToken()
  const url = `https://api.soundcloud.com/users/${id}`

  try {
    return await $fetch(url, {
      headers: soundcloudAuthHeaders(token),
    })
  }
  catch (e: unknown) {
    const err = e as { statusCode?: number, message?: string }
    throw createError({
      statusCode: typeof err.statusCode === 'number' ? err.statusCode : 502,
      statusMessage: err.message ?? 'SoundCloud user error',
    })
  }
})
