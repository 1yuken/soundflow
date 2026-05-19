<script setup lang="ts">
import type { UserSettingsDto } from '#shared/userSettings'
import type { UserTrackListItemDto } from '#shared/userTrack'
import { soundcloudDeckKey } from './composables/useSoundcloudDeck'
import { userUploadPlayerKey } from './composables/useUserUploadPlayer'
import { clearPlaybackSession, readPlaybackSession, writePlaybackSession } from './utils/playbackSession'

const bg = useAppBackground()
const { backgroundStyle } = bg

/** SSR + первый кадр на клиенте: фон из аккаунта до рендера, без вспышки дефолтной картинки. */
const cookieHeaders = import.meta.server ? useRequestHeaders(['cookie']) : undefined
const { data: initialBg } = await useAsyncData(
  'soundflow-initial-settings',
  async () => {
    try {
      const d = await $fetch<UserSettingsDto>('/api/settings', {
        credentials: 'include',
        headers: cookieHeaders,
      })
      return { backgroundDataUrl: d.backgroundDataUrl }
    }
    catch {
      return null
    }
  },
  { default: () => null },
)
if (initialBg.value?.backgroundDataUrl)
  bg.setBackgroundUrl(initialBg.value.backgroundDataUrl)

/** Первый кадр без transition: иначе смена default → свой фон визуально «тянется» ~500ms. */
const bgTransitionReady = ref(false)

const playback = usePlaybackStore()
const playbackFlow = usePlaybackFlowStore()
const { dismissInitialPlayerShell } = useSitePlayerShellLoading()

useSoundflowSeoDefaults()

const scIframeRef = ref<HTMLIFrameElement | null>(null)
const soundcloudDeck = useSoundcloudWidgetPlayback(scIframeRef)
provide(soundcloudDeckKey, soundcloudDeck)

const { advanceQueueOnTrackEnd } = usePlaybackQueueAdvance(soundcloudDeck)

const libraryTracks = useState<UserTrackListItemDto[]>('soundflow-upload-library', () => [])
const userUploadPlayer = useDownloadsLibraryAudio(libraryTracks, soundcloudDeck)
provide(userUploadPlayerKey, userUploadPlayer)
const uploadAudioRef = userUploadPlayer.audioRef

useProfileListenReporting(soundcloudDeck, playback)

const route = useRoute()

function isAuthFormRoute(path: string) {
  return path === '/login' || path === '/register'
}

/** На страницах входа и регистрации музыка не играет в фоне. */
async function pauseAllPlayback() {
  try {
    if (soundcloudDeck.isPlaying.value) {
      await soundcloudDeck.ensureWidget()
      await soundcloudDeck.pause()
    }
  }
  catch (e) {
    console.error(e)
  }
  const uploadEl = uploadAudioRef.value
  if (uploadEl && !uploadEl.paused) {
    uploadEl.pause()
    userUploadPlayer.isPlaying.value = false
  }
}

watch(
  () => route.path,
  (path) => {
    if (!import.meta.client || !isAuthFormRoute(path))
      return
    void pauseAllPlayback()
  },
)

function flushPlaybackSession() {
  if (!import.meta.client)
    return
  const t = playback.activeTrack
  if (!t.id || !t.permalink_url) {
    clearPlaybackSession()
    return
  }
  writePlaybackSession({
    track: { ...t },
    positionMs: soundcloudDeck.positionMs.value,
    wasPlaying: soundcloudDeck.isPlaying.value,
  })
}

let persistTimer: ReturnType<typeof setTimeout> | undefined

function schedulePersistPlayback() {
  if (!import.meta.client || !playback.deckSessionReady)
    return
  if (persistTimer !== undefined)
    clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = undefined
    flushPlaybackSession()
  }, 550)
}

watch(
  () => ({
    id: playback.activeTrack.id,
    url: playback.activeTrack.permalink_url,
    pos: soundcloudDeck.positionMs.value,
    playing: soundcloudDeck.isPlaying.value,
  }),
  schedulePersistPlayback,
)

function waitDeckReady(timeoutMs = 12_000) {
  if (soundcloudDeck.ready.value)
    return Promise.resolve()
  return Promise.race([
    new Promise<void>((resolve) => {
      const stop = watch(
        () => soundcloudDeck.ready.value,
        (ok) => {
          if (ok) {
            stop()
            resolve()
          }
        },
      )
    }),
    new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
  ])
}

onMounted(async () => {
  if (!import.meta.client)
    return

  playbackFlow.setQueueAdvanceOnEnd(advanceQueueOnTrackEnd)

  setTimeout(() => {
    bgTransitionReady.value = true
  }, 600)

  const restoreSession = async () => {
    const s = readPlaybackSession()
    if (!s?.track?.permalink_url)
      return
    await soundcloudDeck.ensureWidget()
    await waitDeckReady(8_000)
    await soundcloudDeck.loadTrack(s.track.permalink_url, {
      autoPlay: false,
      durationMsHint: s.track.durationMs,
      resumePositionMs: s.positionMs,
      suppressSpuriousPlayMs: 650,
    })
  }

  try {
    await Promise.race([
      restoreSession(),
      new Promise<void>(resolve => setTimeout(resolve, 10_000)),
    ])
  }
  catch (e) {
    console.error(e)
  }
  finally {
    playback.markDeckSessionRestored()
    dismissInitialPlayerShell()
  }

  window.addEventListener('pagehide', flushPlaybackSession)
})

onBeforeUnmount(() => {
  if (!import.meta.client)
    return
  playbackFlow.setQueueAdvanceOnEnd(null)
  if (persistTimer !== undefined)
    clearTimeout(persistTimer)
  flushPlaybackSession()
  window.removeEventListener('pagehide', flushPlaybackSession)
})
</script>

<template>
  <div class="min-h-dvh overflow-x-hidden bg-[#101727] text-white">
    <div
      class="pointer-events-none fixed inset-0 bg-cover bg-center"
      :class="bgTransitionReady ? 'transition-[background-image] duration-500' : ''"
      :style="backgroundStyle"
      aria-hidden="true"
    />
    <div
      class="pointer-events-none fixed inset-0 bg-[#8fb0d5]/35 backdrop-blur-[1px]"
      aria-hidden="true"
    />
    <iframe
      ref="scIframeRef"
      title="SoundCloud"
      class="pointer-events-none fixed bottom-0 left-0 z-[5] h-[120px] w-full max-w-[500px] opacity-[0.03]"
      allow="autoplay"
      src="https://w.soundcloud.com/player/?url=https%3A//soundcloud.com/skrillex/scary-monsters-and-nice-sprites"
    />
    <audio
      ref="uploadAudioRef"
      class="sr-only"
      preload="metadata"
    >
    </audio>
    <NuxtPage class="relative z-10" />
  </div>
</template>
