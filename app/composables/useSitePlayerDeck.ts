import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

type LocalBarTrack = Pick<SoundcloudQueueTrack, 'id' | 'title' | 'artist' | 'time'> & {
  cover?: string
  permalink_url?: string
}

/**
 * Плеер в шапке: при активном SoundCloud-треке в сторе — реальный дек и прогресс;
 * иначе — локальный список и флаг isPlaying (мок-страницы).
 */
export function useSitePlayerDeck(
  filteredTracks: Ref<LocalBarTrack[]>,
  currentTrackId: Ref<number>,
  shuffleEnabled: Ref<boolean>,
  isPlaying: Ref<boolean>,
) {
  const scDeck = useSoundcloudDeck()
  const playback = usePlaybackStore()

  const deckActive = computed(
    () => Boolean(playback.activeTrack.id && playback.activeTrack.permalink_url),
  )

  const barTrack = computed((): LocalBarTrack => {
    if (deckActive.value)
      return playback.activeTrack
    const list = filteredTracks.value
    return list.find(t => t.id === currentTrackId.value) ?? list[0]!
  })

  const displayTime = computed(() => {
    if (deckActive.value && scDeck.ready.value)
      return scDeck.timeLabel.value
    return barTrack.value.time
  })

  const scProgress = computed(() => {
    if (!deckActive.value)
      return 0
    const d = scDeck.durationMs.value
    if (!d || d <= 0)
      return 0
    return Math.min(1, Math.max(0, scDeck.positionMs.value / d))
  })

  const uiPlaying = computed(() =>
    deckActive.value ? scDeck.isPlaying.value : isPlaying.value,
  )

  const trackPageId = computed(() =>
    deckActive.value && playback.activeTrack.id > 0 ? playback.activeTrack.id : undefined,
  )

  const coverSrc = computed(() => {
    if (deckActive.value)
      return playback.activeTrack.cover ?? ''
    return ''
  })

  async function togglePlayback() {
    if (deckActive.value) {
      try {
        await scDeck.ensureWidget()
        await scDeck.toggle()
      }
      catch (e) {
        console.error(e)
      }
      return
    }
    if (!filteredTracks.value.length)
      return
    isPlaying.value = !isPlaying.value
  }

  async function onPlayerSeek(ratio: number) {
    if (!deckActive.value)
      return
    const d = scDeck.durationMs.value
    if (!d || d <= 0)
      return
    try {
      await scDeck.seekTo(Math.round(ratio * d))
    }
    catch (e) {
      console.error(e)
    }
  }

  const { skipNext: skipNextRaw, skipPrev: skipPrevRaw } = useQueueNavigation(
    filteredTracks,
    currentTrackId,
    shuffleEnabled,
  )

  function skipNext() {
    if (deckActive.value)
      return
    skipNextRaw()
  }

  function skipPrev() {
    if (deckActive.value)
      return
    skipPrevRaw()
  }

  return {
    barTrack,
    displayTime,
    scProgress,
    uiPlaying,
    togglePlayback,
    onPlayerSeek,
    skipNext,
    skipPrev,
    trackPageId,
    coverSrc,
  }
}
