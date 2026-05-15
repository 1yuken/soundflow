/** Resolve permalink → ресурс (официальный API + OAuth). */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const target = typeof query.url === 'string' ? query.url.trim() : ''
  if (!target) {
    throw createError({ statusCode: 400, statusMessage: 'Укажите параметр url (ссылка soundcloud.com/...)' })
  }

  const token = await getSoundcloudAccessToken()
  const url = new URL('https://api.soundcloud.com/resolve')
  url.searchParams.set('url', target)

  try {
    return await $fetch(url.toString(), {
      headers: soundcloudAuthHeaders(token),
    })
  }
  catch (e: unknown) {
    const err = e as { statusCode?: number, message?: string }
    throw createError({
      statusCode: typeof err.statusCode === 'number' ? err.statusCode : 502,
      statusMessage: err.message ?? 'SoundCloud resolve error',
    })
  }
})
