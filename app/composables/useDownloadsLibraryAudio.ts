import type { UserTrackListItemDto } from '#shared/userTrack'
import type { SoundcloudDeck } from './useSoundcloudDeck'

function formatMmSs(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r.toString().padStart(2, '0')}`
}

/** Плеер загруженных файлов (HTML5), без SoundCloud. */
export function useDownloadsLibraryAudio(
  tracks: Ref<UserTrackListItemDto[]>,
  /** В `app.vue` передайте дек явно: `inject` в том же компоненте, что и `provide`, не сработает. */
  soundcloudDeckInjected?: SoundcloudDeck,
) {
  const scDeck = soundcloudDeckInjected ?? useSoundcloudDeck()
  const playbackFlow = usePlaybackFlowStore()
  const transport = usePlayerTransportStore()
  const { volume } = usePlayerVolume()
  const audioRef = ref<HTMLAudioElement | null>(null)
  const currentId = ref<number | null>(null)
  const isPlaying = ref(false)
  const positionMs = ref(0)
  const durationMs = ref(0)
  let listenersBound = false

  function streamUrl(id: number) {
    return `/api/user-tracks/${id}/stream`
  }

  const displayTime = computed(() => {
    const d = durationMs.value || 0
    const p = positionMs.value || 0
    if (!d)
      return `${formatMmSs(p)} / 0:00`
    return `${formatMmSs(p)} / ${formatMmSs(d)}`
  })

  const scProgress = computed(() => {
    const d = durationMs.value
    if (!d || d <= 0)
      return 0
    return Math.min(1, Math.max(0, positionMs.value / d))
  })

  async function pauseSoundcloud() {
    try {
      if (scDeck.isPlaying.value)
        await scDeck.pause()
    }
    catch {
      /* ignore */
    }
  }

  function applyVolumeToAudio() {
    const a = audioRef.value
    if (!a)
      return
    a.volume = Math.min(1, Math.max(0, volume.value))
  }

  watch(volume, applyVolumeToAudio)

  function bindAudioEl(el: HTMLAudioElement) {
    if (listenersBound)
      return
    listenersBound = true
    el.addEventListener('timeupdate', () => {
      positionMs.value = Math.round(el.currentTime * 1000)
    })
    el.addEventListener('loadedmetadata', () => {
      const sec = el.duration
      durationMs.value = Number.isFinite(sec) ? Math.round(sec * 1000) : 0
    })
    el.addEventListener('ended', () => {
      isPlaying.value = false
      positionMs.value = 0
      if (import.meta.client)
        queueMicrotask(() => void handleUploadNaturalEnd())
    })
    el.addEventListener('play', () => {
      isPlaying.value = true
    })
    el.addEventListener('pause', () => {
      isPlaying.value = false
    })
  }

  watch(
    audioRef,
    (el) => {
      if (el) {
        bindAudioEl(el)
        applyVolumeToAudio()
      }
    },
    { immediate: true },
  )

  function waitUntilCanPlay(a: HTMLAudioElement): Promise<void> {
    if (a.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA)
      return Promise.resolve()
    return new Promise((resolve, reject) => {
      const onOk = () => {
        cleanup()
        resolve()
      }
      const onErr = () => {
        cleanup()
        reject(new Error('audio-load'))
      }
      const cleanup = () => {
        a.removeEventListener('canplay', onOk)
        a.removeEventListener('error', onErr)
      }
      a.addEventListener('canplay', onOk, { once: true })
      a.addEventListener('error', onErr, { once: true })
    })
  }

  async function prepareSource(id: number) {
    const a = audioRef.value
    if (!a)
      return
    await pauseSoundcloud()
    durationMs.value = 0
    positionMs.value = 0
    currentId.value = id
    a.src = streamUrl(id)
    a.load()
  }

  async function playAudioElement(a: HTMLAudioElement) {
    await pauseSoundcloud()
    try {
      await waitUntilCanPlay(a)
      await a.play()
      isPlaying.value = true
      if (import.meta.client)
        playbackFlow.setLastAudioEngine('upload')
    }
    catch {
      isPlaying.value = false
    }
  }

  async function selectTrack(id: number, play: boolean) {
    const a = audioRef.value
    if (!a)
      return
    if (currentId.value !== id)
      await prepareSource(id)
    if (play)
      await playAudioElement(a)
    else {
      a.pause()
      isPlaying.value = false
    }
  }

  async function handleUploadNaturalEnd() {
    const list = tracks.value
    if (!list.length)
      return
    const rm = transport.repeatMode
    const a = audioRef.value
    if (!a)
      return
    if (rm === 2 && currentId.value != null) {
      await selectTrack(currentId.value, true)
      return
    }
    if (upNextIds.value.length > 0) {
      const nextId = upNextIds.value[0]!
      upNextIds.value = upNextIds.value.slice(1)
      await selectTrack(nextId, true)
      return
    }
    const id = currentId.value ?? list[0]!.id
    const idx = list.findIndex(t => t.id === id)
    if (idx < 0)
      return
    if (transport.shuffleEnabled) {
      const pool = list.filter(t => t.id !== id)
      if (!pool.length)
        return
      const pick = pool[Math.floor(Math.random() * pool.length)]!
      await selectTrack(pick.id, true)
      return
    }
    if (idx + 1 < list.length) {
      await selectTrack(list[idx + 1]!.id, true)
      return
    }
    if (rm === 1)
      await selectTrack(list[0]!.id, true)
  }

  async function toggleUploadPlayback() {
    const list = tracks.value
    if (!list.length)
      return
    const a = audioRef.value
    if (!a)
      return
    if (!currentId.value)
      await selectTrack(list[0]!.id, true)
    else if (isPlaying.value) {
      a.pause()
      isPlaying.value = false
    }
    else {
      await playAudioElement(a)
    }
  }

  const upNextIds = ref<number[]>([])

  function enqueueUserTrack(id: number) {
    if (upNextIds.value.includes(id))
      return
    upNextIds.value = [...upNextIds.value, id]
  }

  async function stopUploadPlayback() {
    const a = audioRef.value
    if (a) {
      a.pause()
      a.removeAttribute('src')
      a.load()
    }
    currentId.value = null
    isPlaying.value = false
    positionMs.value = 0
    durationMs.value = 0
  }

  /** После удаления трека из списка: очередь, плеер, текущий id. */
  async function syncPlaybackAfterTrackRemoved(removedId: number) {
    upNextIds.value = upNextIds.value.filter(x => x !== removedId)
    if (currentId.value !== removedId)
      return
    const list = tracks.value
    if (!list.length) {
      await stopUploadPlayback()
      return
    }
    await selectTrack(list[0]!.id, isPlaying.value)
  }

  function skipDelta(delta: number) {
    const list = tracks.value
    if (!list.length)
      return
    if (delta === 1 && upNextIds.value.length > 0) {
      const nextId = upNextIds.value[0]!
      upNextIds.value = upNextIds.value.slice(1)
      void selectTrack(nextId, isPlaying.value)
      return
    }
    const id = currentId.value ?? list[0]!.id
    const idx = list.findIndex(t => t.id === id)
    const next = list[(idx + delta + list.length) % list.length]
    if (next)
      void selectTrack(next.id, isPlaying.value)
  }

  function onPlayerSeek(ratio: number) {
    const a = audioRef.value
    const d = durationMs.value
    if (!a || !d || d <= 0)
      return
    a.currentTime = (Math.min(1, Math.max(0, ratio)) * d) / 1000
    positionMs.value = Math.round(a.currentTime * 1000)
  }

  async function playFromStart() {
    const list = tracks.value
    if (!list[0])
      return
    await selectTrack(list[0].id, true)
  }

  onBeforeUnmount(() => {
    const a = audioRef.value
    if (a) {
      a.pause()
      a.removeAttribute('src')
      a.load()
    }
  })

  return {
    audioRef,
    currentId,
    isPlaying,
    displayTime,
    scProgress,
    libraryTracks: tracks,
    toggleUploadPlayback,
    selectTrack,
    skipNext: () => skipDelta(1),
    skipPrev: () => skipDelta(-1),
    onPlayerSeek,
    playFromStart,
    enqueueUserTrack,
    syncPlaybackAfterTrackRemoved,
  }
}

export type UserUploadPlayerApi = ReturnType<typeof useDownloadsLibraryAudio>
