export const PLAYER_VOLUME_STORAGE_KEY = 'soundflow-player-volume'

const STORAGE_KEY = PLAYER_VOLUME_STORAGE_KEY

const volume = ref(1)
/** Уровень для восстановления после mute по иконке */
const mutedRestoreLevel = ref<number | null>(null)
let clientReady = false

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n))
}

/** Значение из localStorage (если есть), иначе null — для слияния с настройками аккаунта без перетирания локальной громкости. */
export function readStoredPlayerVolume(): number | null {
  if (!import.meta.client)
    return null
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null)
    return null
  const n = Number.parseFloat(raw)
  if (Number.isNaN(n))
    return null
  return clamp01(n)
}

function initFromStorageOnce() {
  if (!import.meta.client || clientReady)
    return
  clientReady = true
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw !== null) {
    const n = Number.parseFloat(raw)
    if (!Number.isNaN(n))
      volume.value = clamp01(n)
  }
  watch(volume, (v) => {
    localStorage.setItem(STORAGE_KEY, String(clamp01(v)))
  })
}

function toggleMute() {
  if (volume.value > 0.001) {
    mutedRestoreLevel.value = volume.value
    volume.value = 0
  }
  else {
    const saved = mutedRestoreLevel.value
    mutedRestoreLevel.value = null
    volume.value = clamp01(
      saved != null && saved > 0.001 ? saved : 0.5,
    )
  }
}

function setVolume(v: number) {
  initFromStorageOnce()
  volume.value = clamp01(v)
}

const isVolumeMuted = computed(() => volume.value <= 0.001)

/** Общая громкость плеера (0–1), синхрон между страницами в сессии + localStorage */
export function usePlayerVolume() {
  initFromStorageOnce()
  return { volume, setVolume, toggleMute, isVolumeMuted }
}
