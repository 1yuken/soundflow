/** Подтягивает громкость в аккаунт после движения слайдера (localStorage остаётся источником для плеера). */
export default defineNuxtPlugin(() => {
  const { user } = useAuth()
  const prefs = useUserSettingsStore()
  const { volume } = usePlayerVolume()
  let timer: ReturnType<typeof setTimeout> | undefined

  function scheduleSave(v: number) {
    if (!user.value)
      return
    if (timer !== undefined)
      clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void prefs.savePartial({ volume: v })
    }, 750)
  }

  watch(volume, scheduleSave)

  watch(user, (u) => {
    if (u)
      scheduleSave(volume.value)
  }, { immediate: true })
})
