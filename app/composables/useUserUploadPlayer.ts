import { computed, inject } from 'vue'
import type { UserUploadPlayerApi } from './useDownloadsLibraryAudio'

export const userUploadPlayerKey: InjectionKey<UserUploadPlayerApi> = Symbol('userUploadPlayer')

/** Глобальный плеер загрузок (provide из app.vue). На SSR может быть null. */
export function useUserUploadPlayer(): UserUploadPlayerApi | null {
  return inject(userUploadPlayerKey, null)
}

/** Удобные флаги и метаданные текущей загрузки для шапки / SitePlayer. */
export function useUserUploadPlayerIfActive() {
  const uploadPlayer = useUserUploadPlayer()
  const preferUploadPlayer = computed(
    () => uploadPlayer != null && uploadPlayer.currentId.value != null,
  )
  const uploadTrackMeta = computed(() => {
    if (!uploadPlayer || uploadPlayer.currentId.value == null)
      return null
    const t = uploadPlayer.libraryTracks.value.find(x => x.id === uploadPlayer!.currentId.value)
    if (!t)
      return null
    return { title: t.title, artist: t.artist, id: t.id }
  })
  return { uploadPlayer, preferUploadPlayer, uploadTrackMeta }
}
