import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

/**
 * Debounced SoundCloud `GET /tracks?q=…` для строки поиска в шапке.
 * Главная страница дополнительно мержит выдачу с локальным каталогом в своём computed.
 */
export function useSoundcloudHeaderApiSearch() {
  const headerSearchQuery = ref('')
  const apiSearchTracks = ref<SoundcloudQueueTrack[]>([])
  let debounceId: ReturnType<typeof setTimeout> | undefined

  watch(headerSearchQuery, (raw) => {
    if (debounceId !== undefined)
      clearTimeout(debounceId)
    const q = raw.trim()
    if (q.length < 2) {
      apiSearchTracks.value = []
      return
    }
    debounceId = setTimeout(async () => {
      debounceId = undefined
      const latest = headerSearchQuery.value.trim()
      if (latest.length < 2) {
        apiSearchTracks.value = []
        return
      }
      try {
        apiSearchTracks.value = await fetchSoundcloudTracks(latest, 24)
      }
      catch (e) {
        console.error(e)
        apiSearchTracks.value = []
      }
    }, 320)
  })

  onBeforeUnmount(() => {
    if (debounceId !== undefined)
      clearTimeout(debounceId)
  })

  return { headerSearchQuery, apiSearchTracks }
}

export function useSoundflowSiteHeaderSearch() {
  const { headerSearchQuery, apiSearchTracks } = useSoundcloudHeaderApiSearch()

  const headerSearchHits = computed(() => {
    const q = headerSearchQuery.value.trim()
    if (!q.length || q.length < 2)
      return undefined
    return apiSearchTracks.value.map(t => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      cover: t.cover,
    }))
  })

  async function onHeaderSearchPick(id: number) {
    headerSearchQuery.value = ''
    await navigateTo(`/track/${id}`)
  }

  return { headerSearchQuery, headerSearchHits, onHeaderSearchPick }
}
