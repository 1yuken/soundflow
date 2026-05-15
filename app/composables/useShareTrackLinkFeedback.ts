import { copyTrackShareLink } from '../utils/shareTrackLink'

/** Копирование ссылки на `/track/:id` с краткой обратной связью в UI. */
export function useShareTrackLinkFeedback() {
  const copiedTrackId = ref<number | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  onUnmounted(() => {
    if (copiedTimer !== undefined)
      clearTimeout(copiedTimer)
  })

  async function shareTrack(trackId: number): Promise<boolean> {
    if (!Number.isFinite(trackId) || trackId <= 0)
      return false
    const ok = await copyTrackShareLink(trackId)
    if (!ok)
      return false
    copiedTrackId.value = trackId
    if (copiedTimer !== undefined)
      clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedTrackId.value = null
      copiedTimer = undefined
    }, 2000)
    return true
  }

  function shareMenuLabel(trackId: number) {
    return copiedTrackId.value === trackId ? 'Ссылка скопирована' : 'Поделиться'
  }

  function shareAriaLabel(trackId: number) {
    return copiedTrackId.value === trackId
      ? 'Ссылка скопирована'
      : 'Поделиться — скопировать ссылку на трек'
  }

  return {
    shareTrack,
    shareMenuLabel,
    shareAriaLabel,
    copiedTrackId,
  }
}
