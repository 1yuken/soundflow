import type { UserSettingsDto } from '#shared/userSettings'
import { readStoredPlayerVolume } from '../composables/usePlayerVolume'

const fetchAuth = { credentials: 'include' as const }

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n))
}

export const useUserSettingsStore = defineStore('userSettings', () => {
  const avatarDataUrl = ref<string | null>(null)
  const backgroundDataUrl = ref<string | null>(null)
  const profileBio = ref<string | null>(null)
  const soundMode = ref(1)
  const volume = ref(1)
  const saving = ref(false)
  const error = ref<string | null>(null)

  function applyToApp() {
    const bg = useAppBackground()
    bg.setBackgroundUrl(backgroundDataUrl.value ?? bg.defaultBackgroundUrl)
    const player = usePlayerVolume()
    const stored = readStoredPlayerVolume()
    if (stored !== null) {
      player.setVolume(stored)
      volume.value = stored
      return
    }
    player.setVolume(clamp01(volume.value))
  }

  function applyDto(d: UserSettingsDto) {
    avatarDataUrl.value = d.avatarDataUrl
    backgroundDataUrl.value = d.backgroundDataUrl
    profileBio.value = d.profileBio
    soundMode.value = d.soundMode
    const stored = readStoredPlayerVolume()
    volume.value = stored !== null ? stored : clamp01(d.volume)
    applyToApp()
  }

  /** true — ответ 200 и настройки применены; false — 401/сеть, UI не меняем. */
  async function fetchSettings(): Promise<boolean> {
    error.value = null
    try {
      const d = await $fetch<UserSettingsDto>('/api/settings', fetchAuth)
      applyDto(d)
      return true
    }
    catch {
      /* 401 или сеть — не трогаем текущий UI */
      return false
    }
  }

  /** Сброс настроек аккаунта в UI; громкость плеера не трогаем — она в localStorage и общем ref. */
  function resetLocal() {
    avatarDataUrl.value = null
    backgroundDataUrl.value = null
    profileBio.value = null
    soundMode.value = 1
    volume.value = 1
    const bg = useAppBackground()
    bg.setBackgroundUrl(bg.defaultBackgroundUrl)
    const stored = readStoredPlayerVolume()
    if (stored !== null) {
      usePlayerVolume().setVolume(stored)
      volume.value = stored
    }
  }

  async function savePartial(patch: Partial<UserSettingsDto>): Promise<boolean> {
    saving.value = true
    error.value = null
    try {
      const d = await $fetch<UserSettingsDto>('/api/settings', {
        method: 'PUT',
        body: patch,
        ...fetchAuth,
      })
      applyDto(d)
      return true
    }
    catch {
      error.value = 'Не удалось сохранить настройки'
      return false
    }
    finally {
      saving.value = false
    }
  }

  return {
    avatarDataUrl,
    backgroundDataUrl,
    profileBio,
    soundMode,
    volume,
    saving,
    error,
    fetchSettings,
    savePartial,
    resetLocal,
    applyToApp,
  }
})
