import type { AddFavoriteTrackBody, FavoriteTrackDto } from '#shared/favoriteTrack'
import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'
import { displayAlbumLabel } from '../utils/displayAlbum'

const fetchAuth = { credentials: 'include' as const }

function formatMmSs(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r.toString().padStart(2, '0')}`
}

export function favoriteDtoToQueueTrack(d: FavoriteTrackDto): SoundcloudQueueTrack {
  return {
    id: d.soundcloudTrackId,
    title: d.title,
    artist: d.artist,
    album: displayAlbumLabel(d.album),
    time: formatMmSs(d.durationMs),
    permalink_url: d.permalinkUrl,
    cover: d.cover,
    durationMs: d.durationMs,
    genre: d.genre,
    playbackCount: d.playbackCount,
  }
}

export function queueTrackToAddBody(t: SoundcloudQueueTrack): AddFavoriteTrackBody {
  return {
    soundcloudTrackId: t.id,
    title: t.title,
    artist: t.artist,
    album: displayAlbumLabel(t.album),
    permalinkUrl: t.permalink_url,
    cover: t.cover,
    durationMs: t.durationMs,
    genre: t.genre,
    playbackCount: t.playbackCount,
  }
}

export const useFavoriteTracksStore = defineStore('favoriteTracks', () => {
  const tracks = ref<FavoriteTrackDto[]>([])
  const loading = ref(false)
  const listError = ref<string | null>(null)
  const actionBusy = ref(false)

  const favoriteSoundcloudIds = computed(() =>
    new Set(tracks.value.map(t => t.soundcloudTrackId)),
  )

  const queueTracks = computed(() => tracks.value.map(favoriteDtoToQueueTrack))

  function isFavorite(soundcloudTrackId: number) {
    return favoriteSoundcloudIds.value.has(soundcloudTrackId)
  }

  function findRowIdBySoundcloudId(soundcloudTrackId: number): number | null {
    const row = tracks.value.find(t => t.soundcloudTrackId === soundcloudTrackId)
    return row?.id ?? null
  }

  function pickErrorMessage(e: unknown): string {
    if (e && typeof e === 'object') {
      const any = e as Record<string, unknown>
      const data = any.data as Record<string, unknown> | undefined
      if (data && typeof data.statusMessage === 'string')
        return data.statusMessage
      if (typeof any.statusMessage === 'string')
        return any.statusMessage
      if (typeof any.message === 'string')
        return any.message
    }
    return 'Ошибка запроса'
  }

  async function fetchList(): Promise<void> {
    loading.value = true
    listError.value = null
    try {
      tracks.value = await $fetch<FavoriteTrackDto[]>('/api/favorite-tracks', fetchAuth)
    }
    catch (e) {
      tracks.value = []
      listError.value = pickErrorMessage(e)
    }
    finally {
      loading.value = false
    }
  }

  async function addTrack(body: AddFavoriteTrackBody): Promise<FavoriteTrackDto | null> {
    actionBusy.value = true
    try {
      const item = await $fetch<FavoriteTrackDto>('/api/favorite-tracks', {
        method: 'POST',
        body,
        ...fetchAuth,
      })
      const idx = tracks.value.findIndex(t => t.soundcloudTrackId === item.soundcloudTrackId)
      if (idx >= 0)
        tracks.value[idx] = { ...item }
      else
        tracks.value = [item, ...tracks.value]
      void useProfileStatsStore().fetchStats()
      return item
    }
    catch (e) {
      listError.value = pickErrorMessage(e)
      return null
    }
    finally {
      actionBusy.value = false
    }
  }

  async function addFromQueueTrack(t: SoundcloudQueueTrack): Promise<boolean> {
    if (!t.permalink_url?.trim())
      return false
    const item = await addTrack(queueTrackToAddBody(t))
    return item != null
  }

  async function removeByRowId(rowId: number): Promise<boolean> {
    actionBusy.value = true
    try {
      await $fetch(`/api/favorite-tracks/${rowId}`, { method: 'DELETE', ...fetchAuth })
      tracks.value = tracks.value.filter(t => t.id !== rowId)
      void useProfileStatsStore().fetchStats()
      return true
    }
    catch (e) {
      listError.value = pickErrorMessage(e)
      return false
    }
    finally {
      actionBusy.value = false
    }
  }

  async function removeBySoundcloudId(soundcloudTrackId: number): Promise<boolean> {
    const rowId = findRowIdBySoundcloudId(soundcloudTrackId)
    if (rowId == null)
      return false
    return removeByRowId(rowId)
  }

  async function toggleFromQueueTrack(t: SoundcloudQueueTrack): Promise<boolean> {
    if (isFavorite(t.id))
      return removeBySoundcloudId(t.id)
    return addFromQueueTrack(t)
  }

  function reset() {
    tracks.value = []
    listError.value = null
    loading.value = false
    actionBusy.value = false
  }

  return {
    tracks,
    queueTracks,
    loading,
    listError,
    actionBusy,
    favoriteSoundcloudIds,
    isFavorite,
    fetchList,
    addTrack,
    addFromQueueTrack,
    removeByRowId,
    removeBySoundcloudId,
    toggleFromQueueTrack,
    reset,
  }
})
