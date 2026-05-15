/**
 * Страница регистрирует обработчик окончания трека SoundCloud (FINISH виджета).
 * HTML5 загрузки обрабатываются в composable; lastAudioEngine отсекает ложные FINISH.
 */
export const usePlaybackFlowStore = defineStore('playbackFlow', () => {
  const onSoundcloudTrackEnded = ref<(() => void) | null>(null)
  const queueAdvanceOnEnd = ref<(() => boolean) | null>(null)
  const lastAudioEngine = ref<'sc' | 'upload' | null>(null)

  function setLastAudioEngine(e: 'sc' | 'upload' | null) {
    lastAudioEngine.value = e
  }

  function setOnSoundcloudTrackEnded(fn: (() => void) | null) {
    onSoundcloudTrackEnded.value = fn
  }

  function setQueueAdvanceOnEnd(fn: (() => boolean) | null) {
    queueAdvanceOnEnd.value = fn
  }

  function emitSoundcloudTrackFinished() {
    if (lastAudioEngine.value !== 'sc')
      return
    try {
      if (queueAdvanceOnEnd.value?.())
        return
      onSoundcloudTrackEnded.value?.()
    }
    catch (e) {
      console.error(e)
    }
  }

  return {
    setOnSoundcloudTrackEnded,
    setQueueAdvanceOnEnd,
    emitSoundcloudTrackFinished,
    setLastAudioEngine,
    lastAudioEngine,
  }
})
