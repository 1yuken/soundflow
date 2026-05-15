import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

/** Кнопка «в избранное» для SoundCloud-трека на странице трека. */
export function useFavoriteHeart(getTrack: () => SoundcloudQueueTrack | null | undefined) {
  const { user: authUser } = useAuth()
  const favoriteStore = useFavoriteTracksStore()
  const busy = ref(false)

  onMounted(() => {
    if (authUser.value && !favoriteStore.tracks.length)
      void favoriteStore.fetchList()
  })

  watch(authUser, (cur) => {
    if (cur && !favoriteStore.tracks.length)
      void favoriteStore.fetchList()
  })

  const isFavorite = computed(() => {
    const t = getTrack()
    return t ? favoriteStore.isFavorite(t.id) : false
  })

  async function toggleFavorite() {
    const t = getTrack()
    if (!t?.permalink_url?.trim())
      return
    if (!authUser.value) {
      await navigateTo('/login')
      return
    }
    busy.value = true
    await favoriteStore.toggleFromQueueTrack(t)
    busy.value = false
  }

  return { isFavorite, toggleFavorite, busy }
}
