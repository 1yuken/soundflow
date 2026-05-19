import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'
import { readPlaybackSession } from '../utils/playbackSession'

const EMPTY: SoundcloudQueueTrack = {
  id: 0,
  title: '',
  artist: '',
  album: '',
  time: '0:00',
  permalink_url: '',
  cover: '',
}

export const usePlaybackStore = defineStore('playback', () => {
  const activeTrack = ref<SoundcloudQueueTrack>({ ...EMPTY })

  /** false — ждём восстановления дека из localStorage (см. app.vue), чтобы главная не перебила load */
  const deckSessionReady = ref(true)

  function prepareSessionRestoreFromStorage() {
    if (!import.meta.client)
      return
    const s = readPlaybackSession()
    if (s?.track?.id && s.track.permalink_url) {
      deckSessionReady.value = false
      activeTrack.value = { ...s.track }
    }
  }

  function markDeckSessionRestored() {
    deckSessionReady.value = true
  }

  function whenDeckSessionReady(timeoutMs = 10_000) {
    if (deckSessionReady.value)
      return Promise.resolve()
    return Promise.race([
      new Promise<void>((resolve) => {
        const stop = watch(deckSessionReady, (ok) => {
          if (ok) {
            stop()
            resolve()
          }
        })
      }),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          if (!deckSessionReady.value)
            deckSessionReady.value = true
          resolve()
        }, timeoutMs)
      }),
    ])
  }

  function setActiveTrack(t: SoundcloudQueueTrack | null) {
    if (t && t.id)
      activeTrack.value = { ...t }
    else
      activeTrack.value = { ...EMPTY }
  }

  return {
    activeTrack,
    setActiveTrack,
    EMPTY,
    deckSessionReady,
    prepareSessionRestoreFromStorage,
    markDeckSessionRestored,
    whenDeckSessionReady,
  }
})
