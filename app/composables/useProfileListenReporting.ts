import type { SoundcloudDeck } from './useSoundcloudWidgetPlayback'
import { usePlaybackStore } from '../stores/playback'

type PlaybackStore = ReturnType<typeof usePlaybackStore>

/**
 * Периодически и при паузе отправляет накопленное время прослушивания в API (сессия).
 * Считает по приросту позиции SoundCloud-виджета, без дублирования с таймером «настенных» секунд.
 */
export function useProfileListenReporting(deck: SoundcloudDeck, playback: PlaybackStore) {
  const auth = useAuth()
  const stats = useProfileStatsStore()

  let segmentStartMs = 0
  let tickTimer: ReturnType<typeof setInterval> | undefined

  async function flushByPosition(minSeconds = 1) {
    if (!import.meta.client || !auth.user.value)
      return
    const pos = deck.positionMs.value
    const delta = Math.max(0, pos - segmentStartMs)
    const sec = Math.min(600, Math.round(delta / 1000))
    segmentStartMs = pos
    if (sec >= minSeconds)
      await stats.reportListenSeconds(sec)
  }

  function clearTick() {
    if (tickTimer !== undefined) {
      clearInterval(tickTimer)
      tickTimer = undefined
    }
  }

  function startTickWhilePlaying() {
    clearTick()
    tickTimer = setInterval(() => {
      if (!deck.isPlaying.value || !playback.activeTrack.id)
        return
      void flushByPosition(15)
    }, 90_000)
  }

  watch(
    () => deck.isPlaying.value,
    (playing, wasPlaying) => {
      if (!import.meta.client || !auth.user.value)
        return
      if (playing) {
        segmentStartMs = deck.positionMs.value
        startTickWhilePlaying()
      }
      else if (wasPlaying) {
        clearTick()
        void flushByPosition(1)
      }
    },
  )

  watch(
    () => playback.activeTrack.id,
    (id, prev) => {
      if (!import.meta.client || !auth.user.value)
        return
      if (prev === undefined || prev === id)
        return
      if (deck.isPlaying.value)
        void flushByPosition(1)
      segmentStartMs = deck.positionMs.value
    },
  )

  function onPageHide() {
    if (deck.isPlaying.value)
      void flushByPosition(1)
  }

  onMounted(() => {
    if (import.meta.client)
      window.addEventListener('pagehide', onPageHide)
  })

  onBeforeUnmount(() => {
    clearTick()
    if (import.meta.client)
      window.removeEventListener('pagehide', onPageHide)
  })
}
