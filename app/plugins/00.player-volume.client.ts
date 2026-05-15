/** Раньше auth: подтянуть громкость из localStorage до fetchSettings / resetLocal. */
export default defineNuxtPlugin(() => {
  usePlayerVolume()
})
