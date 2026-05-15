import type { SoundcloudQueueTrack } from './useSoundcloudWidgetPlayback'

type PlayMode = 'force' | 'autoplay' | 'inherit'

export function usePlaySoundcloudTrack(options: {
  listTracks: Ref<SoundcloudQueueTrack[]>
  currentTrackId: Ref<number>
  scPlayForced: Ref<boolean>
  scAutoPlayNext: Ref<boolean>
}) {
  const scDeck = useSoundcloudDeck()
  const playback = usePlaybackStore()

  function playTrack(t: SoundcloudQueueTrack, mode: PlayMode = 'inherit') {
    if (!t.id || !t.permalink_url?.trim())
      return

    playback.setActiveTrack(t)
    const inList = options.listTracks.value.some(x => x.id === t.id)

    if (inList) {
      if (mode === 'force')
        options.scPlayForced.value = true
      else if (mode === 'autoplay')
        options.scAutoPlayNext.value = true
      options.currentTrackId.value = t.id
      return
    }

    let autoPlay = false
    if (mode === 'force' || mode === 'autoplay')
      autoPlay = true
    else
      autoPlay = scDeck.isPlaying.value

    void scDeck.ensureWidget()
      .then(() => scDeck.loadTrack(t.permalink_url, {
        autoPlay,
        durationMsHint: t.durationMs,
      }))
      .catch((e) => {
        console.error(e)
      })
  }

  return { playTrack }
}
