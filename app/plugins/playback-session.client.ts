export default defineNuxtPlugin(() => {
  usePlaybackStore().prepareSessionRestoreFromStorage()
})
