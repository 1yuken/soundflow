import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'

function cloneTrack(t: SoundcloudQueueTrack): SoundcloudQueueTrack {
  return { ...t }
}

export const usePlaybackQueueStore = defineStore('playbackQueue', () => {
  const items = ref<SoundcloudQueueTrack[]>([])
  const modalOpen = ref(false)

  function add(track: SoundcloudQueueTrack, opts?: { allowDuplicate?: boolean }): boolean {
    if (!track.id || !track.permalink_url?.trim())
      return false
    if (!opts?.allowDuplicate && items.value.some(t => t.id === track.id))
      return false
    items.value.push(cloneTrack(track))
    return true
  }

  function removeAt(index: number) {
    if (index < 0 || index >= items.value.length)
      return
    items.value.splice(index, 1)
  }

  function removeById(id: number) {
    items.value = items.value.filter(t => t.id !== id)
  }

  function clear() {
    items.value = []
  }

  function peekNext(): SoundcloudQueueTrack | null {
    return items.value[0] ?? null
  }

  function consumeHead() {
    if (items.value.length)
      items.value.shift()
  }

  /** @deprecated используйте peekNext + consumeHead */
  function takeNext(): SoundcloudQueueTrack | null {
    const next = peekNext()
    if (next)
      consumeHead()
    return next
  }

  function openModal() {
    modalOpen.value = true
  }

  function closeModal() {
    modalOpen.value = false
  }

  const count = computed(() => items.value.length)

  return {
    items,
    modalOpen,
    count,
    add,
    removeAt,
    removeById,
    clear,
    peekNext,
    consumeHead,
    takeNext,
    openModal,
    closeModal,
  }
})
