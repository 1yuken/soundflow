import {
  resolveArtistPageId,
  type ArtistNameLookup,
  type SoundcloudQueueTrack,
} from './useSoundcloudWidgetPlayback'

/** Ссылки из SitePlayer на страницы трека и артиста. */
export function useSitePlayerPageLinks(
  barTrack: MaybeRefOrGetter<SoundcloudQueueTrack>,
  options?: {
    preferUpload?: MaybeRefOrGetter<boolean>
    /** На главной — подставить id артиста по совпадению имени с блоком «Артисты». */
    artistsByName?: MaybeRefOrGetter<ArtistNameLookup[] | undefined>
  },
) {
  const playback = usePlaybackStore()

  const sitePlayerTrackPageId = computed(() => {
    if (options?.preferUpload != null && toValue(options.preferUpload))
      return undefined
    const id = toValue(barTrack).id
    return id > 0 ? id : undefined
  })

  const sitePlayerArtistPageId = computed(() => {
    if (options?.preferUpload != null && toValue(options.preferUpload))
      return undefined
    const bar = toValue(barTrack)
    return resolveArtistPageId(bar, {
      fallbackTrack: playback.activeTrack,
      artistsByName: options?.artistsByName != null ? toValue(options.artistsByName) : undefined,
    })
  })

  return { sitePlayerTrackPageId, sitePlayerArtistPageId }
}
