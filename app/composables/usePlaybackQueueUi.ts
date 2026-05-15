import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

/** Обработчики кнопок очереди в SitePlayer. */
export function useSitePlayerQueueEvents(getTrack?: () => SoundcloudQueueTrack) {
  const playback = usePlaybackStore()
  return usePlaybackQueueUi(() => {
    const t = getTrack?.()
    if (t?.id && t.permalink_url?.trim())
      return t
    return playback.activeTrack
  })
}

export function usePlaybackQueueUi(getTrack: () => SoundcloudQueueTrack) {
  const queue = usePlaybackQueueStore()

  function addCurrentToQueue() {
    const t = getTrack()
    if (t.id && t.permalink_url?.trim())
      queue.add(t)
  }

  function addTrackToQueue(t: SoundcloudQueueTrack) {
    if (t.id && t.permalink_url?.trim())
      queue.add(t)
  }

  return {
    queueCount: computed(() => queue.count),
    addCurrentToQueue,
    addTrackToQueue,
  }
}
