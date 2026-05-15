import type { SoundcloudDeck } from './useSoundcloudDeck'
import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

/** Воспроизведение трека из глобальной очереди — всегда loadTrack + autoPlay. */
export function usePlayQueuedTrack(options?: {
  deck?: SoundcloudDeck
  currentTrackId?: Ref<number>
  listTracks?: Ref<SoundcloudQueueTrack[]>
}) {
  const scDeck = options?.deck ?? useSoundcloudDeck()
  const playback = usePlaybackStore()

  function playQueuedTrack(t: SoundcloudQueueTrack) {
    if (!t.id || !t.permalink_url?.trim())
      return

    playback.setActiveTrack(t)

    if (options?.currentTrackId && options?.listTracks?.value.some(x => x.id === t.id))
      options.currentTrackId.value = t.id

    void scDeck.ensureWidget()
      .then(() => scDeck.loadTrack(t.permalink_url, {
        autoPlay: true,
        durationMsHint: t.durationMs,
      }))
      .catch((e) => {
        console.error(e)
      })
  }

  return { playQueuedTrack }
}
