import type { SoundcloudDeck } from './useSoundcloudDeck'

/** Автопереход на следующий трек глобальной очереди по событию FINISH SoundCloud. */
export function usePlaybackQueueAdvance(deck: SoundcloudDeck) {
  const playback = usePlaybackStore()
  const queue = usePlaybackQueueStore()
  const { playQueuedTrack } = usePlayQueuedTrack({ deck })

  function advanceQueueOnTrackEnd(): boolean {
    const transport = usePlayerTransportStore()
    if (transport.repeatMode === 2)
      return false

    const active = playback.activeTrack
    if (!active.id || !active.permalink_url?.trim())
      return false

    if (queue.peekNext()?.id === active.id)
      queue.consumeHead()

    const next = queue.peekNext()
    if (!next)
      return false

    playQueuedTrack(next)
    return true
  }

  return { advanceQueueOnTrackEnd }
}
