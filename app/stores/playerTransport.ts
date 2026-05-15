const STORAGE_KEY = 'soundflow-player-transport-v1'

function readStoredTransport(): { shuffle: boolean, repeat: number } | null {
  if (!import.meta.client)
    return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw)
      return null
    const o = JSON.parse(raw) as { shuffle?: boolean, repeat?: number }
    const shuffle = typeof o.shuffle === 'boolean' ? o.shuffle : false
    const repeat = typeof o.repeat === 'number' && o.repeat >= 0 && o.repeat <= 2 ? o.repeat : 0
    return { shuffle, repeat }
  }
  catch {
    return null
  }
}

function writeStoredTransport(shuffle: boolean, repeat: number) {
  if (!import.meta.client)
    return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ shuffle, repeat }))
  }
  catch {
    /* ignore quota */
  }
}

/** Shuffle и режим повтора плеера: общие для страниц, сохраняются в localStorage. */
export const usePlayerTransportStore = defineStore('playerTransport', () => {
  const stored = import.meta.client ? readStoredTransport() : null
  const shuffleEnabled = ref(stored?.shuffle ?? false)
  const repeatMode = ref(stored?.repeat ?? 0)

  watch(
    [shuffleEnabled, repeatMode],
    () => writeStoredTransport(shuffleEnabled.value, repeatMode.value),
    { deep: true },
  )

  function toggleShuffle() {
    shuffleEnabled.value = !shuffleEnabled.value
  }

  function cycleRepeat() {
    repeatMode.value = (repeatMode.value + 1) % 3
  }

  return {
    shuffleEnabled,
    repeatMode,
    toggleShuffle,
    cycleRepeat,
  }
})
