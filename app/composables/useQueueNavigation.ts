import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'
import { usePlaybackQueueStore } from '../stores/playbackQueue'
import { usePlayerTransportStore } from '../stores/playerTransport'

/**
 * Переключение трека по очереди с учётом shuffle и списка треков (при поиске — по совпадениям).
 * Если передан `playQueuedTrack`, сначала играет треки из глобальной очереди (playbackQueue).
 */
export function useQueueNavigation<T extends { id: number }>(
  tracks: Ref<T[]>,
  currentTrackId: Ref<number>,
  shuffleEnabled: Ref<boolean>,
  playQueuedTrack?: (track: SoundcloudQueueTrack) => void,
) {
  const transport = usePlayerTransportStore()
  const playbackQueue = usePlaybackQueueStore()

  function tryPlayFromUserQueue(opts?: { skipCurrentHead?: boolean }): boolean {
    if (!playQueuedTrack)
      return false
    const playback = usePlaybackStore()
    const head = playbackQueue.peekNext()
    if (!head)
      return false
    if (opts?.skipCurrentHead && playback.activeTrack.id === head.id) {
      playbackQueue.consumeHead()
      const after = playbackQueue.peekNext()
      if (!after)
        return false
      playQueuedTrack(after)
      return true
    }
    playQueuedTrack(head)
    return true
  }

  /** Автопереход по окончании трека (список страницы). Очередь — в app.vue через playbackFlow. */
  function advanceOnNaturalEnd() {
    const list = tracks.value
    if (!list.length)
      return
    const rm = transport.repeatMode
    const ids = list.map(t => t.id)
    const idx = ids.indexOf(currentTrackId.value)
    if (idx < 0) {
      currentTrackId.value = list[0]!.id
      return
    }
    if (rm === 2)
      return
    if (shuffleEnabled.value) {
      const pool = ids.filter(id => id !== currentTrackId.value)
      if (!pool.length)
        return
      currentTrackId.value = pool[Math.floor(Math.random() * pool.length)]!
      return
    }
    if (idx + 1 < list.length) {
      currentTrackId.value = list[idx + 1]!.id
      return
    }
    if (rm === 1)
      currentTrackId.value = list[0]!.id
  }

  function skipNext() {
    if (tryPlayFromUserQueue({ skipCurrentHead: true }))
      return
    const list = tracks.value
    if (!list.length)
      return
    const ids = list.map(t => t.id)
    const idx = ids.indexOf(currentTrackId.value)
    if (idx < 0) {
      currentTrackId.value = list[0]!.id
      return
    }
    if (shuffleEnabled.value) {
      const pool = ids.filter(id => id !== currentTrackId.value)
      if (!pool.length)
        return
      currentTrackId.value = pool[Math.floor(Math.random() * pool.length)]!
      return
    }
    const nextIdx = (idx + 1) % list.length
    currentTrackId.value = list[nextIdx]!.id
  }

  function skipPrev() {
    const list = tracks.value
    if (!list.length)
      return
    const ids = list.map(t => t.id)
    const idx = ids.indexOf(currentTrackId.value)
    if (idx < 0) {
      currentTrackId.value = list[0]!.id
      return
    }
    if (shuffleEnabled.value) {
      const pool = ids.filter(id => id !== currentTrackId.value)
      if (!pool.length)
        return
      currentTrackId.value = pool[Math.floor(Math.random() * pool.length)]!
      return
    }
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1
    currentTrackId.value = list[prevIdx]!.id
  }

  return { skipNext, skipPrev, advanceOnNaturalEnd }
}
