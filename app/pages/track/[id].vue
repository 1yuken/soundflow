<script setup lang="ts">
import { artistPageIdFromTrack, type SoundcloudQueueTrack, type SoundcloudTrackPageDetail } from '../../composables/useSoundcloudWidgetPlayback'

const route = useRoute()

const { headerSearchQuery, headerSearchHits, onHeaderSearchPick } = useSoundflowSiteHeaderSearch()
const { showInitialPlayerShell } = useSitePlayerShellLoading()

const footerLinks = [
  'Правообладателям',
  'Пользовательское соглашение',
  'Правила загрузки',
  'Политика конфиденциальности',
  'Справка',
]

const EMPTY: SoundcloudTrackPageDetail = {
  id: 0,
  title: '',
  artist: '',
  album: '',
  time: '0:00',
  permalink_url: '',
  cover: '',
  coverHero: '',
  playbackCount: 0,
  createdAt: '',
  genre: '',
}

const track = ref<SoundcloudTrackPageDetail | null>(null)
const loadError = ref<string | null>(null)
const pageBusy = ref(true)

const { isFavorite: trackIsFavorite, toggleFavorite, busy: favoriteBusy } = useFavoriteHeart(() => track.value)

const scDeck = useSoundcloudDeck()
const playback = usePlaybackStore()
const { preferUploadPlayer, uploadTrackMeta, uploadPlayer } = useUserUploadPlayerIfActive()
const currentTrackId = ref(0)
const scPlayForced = ref(false)
const scAutoPlayNext = ref(false)
const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)
const playbackFlow = usePlaybackFlowStore()

const queueTracks = computed(() => (track.value ? [track.value] : []))

const currentTrack = computed((): SoundcloudTrackPageDetail => {
  if (track.value && currentTrackId.value === track.value.id)
    return track.value
  return track.value ?? EMPTY
})

const { addCurrentToQueue, addTrackToQueue } = useSitePlayerQueueEvents(() => playerBarTrack.value)
const { shareTrack, shareMenuLabel } = useShareTrackLinkFeedback()

const heroMenuOpen = ref(false)
const heroMenuWrapRef = ref<HTMLElement | null>(null)

function toggleHeroMenu(e: Event) {
  e.stopPropagation()
  heroMenuOpen.value = !heroMenuOpen.value
}

function closeHeroMenu() {
  heroMenuOpen.value = false
}

function addPageTrackToQueue() {
  const t = track.value
  if (t)
    addTrackToQueue(t)
  closeHeroMenu()
}

async function sharePageTrack() {
  const id = track.value?.id
  if (!id)
    return
  await shareTrack(id)
  closeHeroMenu()
}

function onHeroMenuPointerDown(e: PointerEvent) {
  const root = heroMenuWrapRef.value
  if (!root || !heroMenuOpen.value)
    return
  if (!root.contains(e.target as Node))
    closeHeroMenu()
}

const playerBarTrack = computed((): SoundcloudQueueTrack => {
  const t = track.value
  const active = playback.activeTrack
  const activeId = active.id
  const pageId = t?.id ?? 0
  /** Открыли страницу другого трека без «Играть» — в шапке остаётся то, что реально в деке */
  if (pageId > 0 && activeId > 0 && activeId !== pageId && active.permalink_url?.trim())
    return active
  if (t?.permalink_url)
    return t
  if (active.permalink_url?.trim())
    return active
  return currentTrack.value
})

const pageTrackIsLive = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return false
  const t = track.value
  if (!t?.id)
    return false
  return playback.activeTrack.id === t.id && scDeck.isPlaying.value
})

watch(currentTrackId, (id) => {
  const t = track.value
  if (!id || !t?.permalink_url || id !== t.id)
    return
  let autoplay = false
  if (scPlayForced.value) {
    scPlayForced.value = false
    autoplay = true
  }
  else if (scAutoPlayNext.value) {
    scAutoPlayNext.value = false
    autoplay = true
  }
  else {
    return
  }
  playback.setActiveTrack(t)
  void scDeck.loadTrack(t.permalink_url, {
    autoPlay: autoplay,
    durationMsHint: t.durationMs,
  }).catch((e) => {
    console.error(e)
  })
})

watch(() => route.params.id, () => {
  void loadPage()
}, { immediate: true })

async function loadPage() {
  loadError.value = null
  pageBusy.value = true
  const id = Number.parseInt(String(route.params.id), 10)
  if (!Number.isFinite(id) || id <= 0) {
    track.value = null
    currentTrackId.value = 0
    loadError.value = 'Некорректная ссылка'
    pageBusy.value = false
    return
  }
  if (!track.value || track.value.id !== id) {
    track.value = null
    currentTrackId.value = 0
  }
  try {
    const t = await fetchSoundcloudTrackById(id)
    if (!t) {
      track.value = null
      currentTrackId.value = 0
      loadError.value = 'Трек не найден'
      pageBusy.value = false
      return
    }
    track.value = t
    currentTrackId.value = t.id
  }
  catch (e) {
    loadError.value = e instanceof Error ? e.message : 'Не удалось загрузить трек'
  }
  finally {
    pageBusy.value = false
  }
}

const playsFormatted = computed(() => {
  const n = track.value?.playbackCount ?? 0
  return new Intl.NumberFormat('ru-RU').format(n)
})

const releaseDateFormatted = computed(() => {
  const raw = track.value?.createdAt
  if (!raw)
    return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime()))
    return ''
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
})

const releaseYear = computed(() => {
  const raw = track.value?.createdAt
  if (!raw)
    return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime()))
    return ''
  return String(d.getFullYear())
})

function formatRuDurationParts(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(s / 60)
  const sec = s % 60
  const parts: string[] = []
  if (m > 0)
    parts.push(`${m} мин.`)
  parts.push(`${sec} сек.`)
  return parts.join(' ')
}

const trackArtistPageId = computed(() => artistPageIdFromTrack(track.value))

const subtitleMetaLine = computed(() => {
  const t = track.value
  if (!t)
    return ''
  const bits = [t.genre || t.album, releaseYear.value].filter(Boolean)
  const dur = t.durationMs ? formatRuDurationParts(t.durationMs) : t.time
  return `${bits.join(' • ')} • 1 трек, ${dur}`
})

const displayTime = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.displayTime.value
  if (playerBarTrack.value.id && scDeck.ready.value)
    return scDeck.timeLabel.value
  return playerBarTrack.value.time
})

const sitePlayerTitle = computed(() => {
  if (preferUploadPlayer.value && uploadTrackMeta.value)
    return uploadTrackMeta.value.title
  return playerBarTrack.value.title
})

const sitePlayerArtist = computed(() => {
  if (preferUploadPlayer.value && uploadTrackMeta.value)
    return uploadTrackMeta.value.artist
  return playerBarTrack.value.artist
})

const scIsPlaying = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.isPlaying.value
  return scDeck.isPlaying.value
})

const scProgress = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.scProgress.value
  const d = scDeck.durationMs.value
  if (!d || !playback.activeTrack.permalink_url?.trim())
    return 0
  return Math.min(1, Math.max(0, scDeck.positionMs.value / d))
})

const sitePlayerCover = computed(() =>
  preferUploadPlayer.value ? '' : (playerBarTrack.value.id ? playerBarTrack.value.cover : ''),
)

const { sitePlayerTrackPageId, sitePlayerArtistPageId } = useSitePlayerPageLinks(playerBarTrack, {
  preferUpload: preferUploadPlayer,
})

async function togglePlayback() {
  if (preferUploadPlayer.value && uploadPlayer) {
    await uploadPlayer.toggleUploadPlayback()
    return
  }
  if (!playerBarTrack.value?.id)
    return
  const t = track.value
  if (t?.id && playerBarTrack.value.id === t.id && playback.activeTrack.id !== t.id) {
    playHero()
    return
  }
  try {
    await scDeck.ensureWidget()
    await scDeck.toggle()
  }
  catch (e) {
    console.error(e)
  }
}

async function onPlayerSeek(ratio: number) {
  if (preferUploadPlayer.value && uploadPlayer) {
    uploadPlayer.onPlayerSeek(ratio)
    return
  }
  const d = scDeck.durationMs.value
  if (!d || d <= 0)
    return
  try {
    await scDeck.seekTo(Math.round(ratio * d))
  }
  catch (e) {
    console.error(e)
  }
}

function toggleShuffle() {
  transport.toggleShuffle()
}

function cycleRepeat() {
  transport.cycleRepeat()
}

const { playQueuedTrack } = usePlayQueuedTrack({ currentTrackId, listTracks: queueTracks })

const { skipNext, skipPrev, advanceOnNaturalEnd } = useQueueNavigation(
  queueTracks,
  currentTrackId,
  shuffleEnabled,
  playQueuedTrack,
)

function skipNextMerged() {
  if (preferUploadPlayer.value && uploadPlayer)
    uploadPlayer.skipNext()
  else
    skipNext()
}

function skipPrevMerged() {
  if (preferUploadPlayer.value && uploadPlayer)
    uploadPlayer.skipPrev()
  else
    skipPrev()
}

function handleSoundcloudNaturalEnd() {
  const t = playback.activeTrack
  if (!t.id || !t.permalink_url?.trim())
    return
  if (transport.repeatMode === 2) {
    void scDeck.loadTrack(t.permalink_url, {
      autoPlay: true,
      forceReload: true,
      durationMsHint: t.durationMs,
    }).catch((e) => {
      console.error(e)
    })
    return
  }
  if (queueTracks.value.length <= 1 && transport.repeatMode === 1) {
    void scDeck.loadTrack(t.permalink_url, {
      autoPlay: true,
      forceReload: true,
      durationMsHint: t.durationMs,
    }).catch((e) => {
      console.error(e)
    })
    return
  }
  const prevId = currentTrackId.value
  scAutoPlayNext.value = true
  advanceOnNaturalEnd()
  if (currentTrackId.value === prevId)
    scAutoPlayNext.value = false
}

onMounted(() => {
  playbackFlow.setOnSoundcloudTrackEnded(handleSoundcloudNaturalEnd)
  document.addEventListener('pointerdown', onHeroMenuPointerDown, true)
})

onUnmounted(() => {
  playbackFlow.setOnSoundcloudTrackEnded(null)
  document.removeEventListener('pointerdown', onHeroMenuPointerDown, true)
})

function playHero() {
  const t = track.value
  if (!t)
    return
  if (currentTrackId.value === t.id) {
    void scDeck.ensureWidget()
      .then(() => {
        playback.setActiveTrack(t)
        return void scDeck.loadTrack(t.permalink_url, {
          autoPlay: true,
          durationMsHint: t.durationMs,
          forceReload: true,
        })
      })
      .catch((e) => {
        console.error(e)
      })
    return
  }
  scPlayForced.value = true
  currentTrackId.value = t.id
}

function onRowActivate() {
  if (!track.value)
    return
  if (pageTrackIsLive.value)
    void togglePlayback()
  else
    playHero()
}

function onTrackRowPlayColumnClick() {
  onRowActivate()
}

useSoundflowSeo({
  title: () => {
    const t = track.value
    return t?.title ? soundflowPageTitle(t.title) : soundflowPageTitle('Трек')
  },
  description: () => {
    const t = track.value
    if (!t?.title)
      return 'Страница трека на SoundFlow — прослушивание, очередь и избранное.'
    const artist = t.artist?.trim()
    const genre = t.genre?.trim()
    const bits = [`Слушайте «${t.title}»`]
    if (artist)
      bits.push(`исполнитель ${artist}`)
    if (genre)
      bits.push(`жанр: ${genre}`)
    return `${bits.join(', ')} на SoundFlow.`
  },
})
</script>

<template>
  <main class="relative min-h-dvh overflow-x-hidden text-white">
    <div class="relative z-10 mx-auto grid w-full max-w-[1780px] grid-cols-[64px_1fr] gap-1 px-4 py-5 sm:px-8 lg:grid-cols-[78px_1fr] lg:px-10">
      <SiteSidebar />

      <section class="flex min-w-0 flex-col gap-4">
        <SiteHeader
          v-model="headerSearchQuery"
          :search-hits="headerSearchHits"
          @select-search-hit="onHeaderSearchPick"
        />

        <SitePlayer
          :loading="showInitialPlayerShell"
          :title="sitePlayerTitle"
          :artist="sitePlayerArtist"
          :time="displayTime"
          :cover-src="sitePlayerCover"
          :track-page-id="sitePlayerTrackPageId"
          :artist-page-id="sitePlayerArtistPageId"
          :progress="scProgress"
          check-icon-class="text-[#38BF41]"
          :is-playing="scIsPlaying"
          :shuffle-enabled="shuffleEnabled"
          :repeat-mode="repeatMode"
          @prev="skipPrevMerged"
          @next="skipNextMerged"
          @toggle-play="togglePlayback"
          @seek="onPlayerSeek"
          @toggle-shuffle="toggleShuffle"
          @cycle-repeat="cycleRepeat"
          @add-to-queue="addCurrentToQueue"
        />

        <div
          v-if="loadError"
          class="glass-panel rounded-[22px] px-8 py-16 text-center"
        >
          <p class="mb-6 text-lg text-white/85">
            {{ loadError }}
          </p>
          <NuxtLink
            to="/"
            class="glass-pill inline-flex h-12 items-center px-8 text-base font-semibold text-white transition hover:bg-white/20"
          >
            На главную
          </NuxtLink>
        </div>

        <template v-else-if="track">
          <article class="glass-panel overflow-hidden rounded-[22px]">
            <div
              class="relative border-b border-white/10 bg-gradient-to-b from-[#1c2740]/95 to-[#101727]/40 px-5 pb-8 pt-8 sm:px-8 sm:pb-10 sm:pt-10"
            >
              <div class="flex flex-col gap-8 lg:flex-row lg:items-end lg:gap-10">
                <TrackArtwork
                  :src="track.coverHero || track.cover"
                  alt=""
                  class="mx-auto aspect-square w-full max-w-[min(100%,280px)] shrink-0 rounded-2xl shadow-2xl shadow-black/40 ring-1 ring-inset ring-white/15 sm:max-w-[320px] lg:mx-0 lg:max-w-[280px]"
                />
                <div class="min-w-0 flex-1 space-y-3 lg:pb-1">
                  <p class="text-sm font-semibold uppercase tracking-wide text-white/60">
                    Сингл
                  </p>
                  <h1 class="font-[family-name:Montserrat,sans-serif] text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                    {{ track.title }}
                  </h1>
                  <p class="max-w-3xl text-base leading-snug text-white/75 sm:text-lg">
                    <NuxtLink
                      v-if="trackArtistPageId"
                      :to="`/artist/${trackArtistPageId}`"
                      class="font-medium text-white/90 transition hover:text-white hover:underline"
                    >
                      {{ track.artist }}
                    </NuxtLink>
                    <span v-else-if="track.artist">{{ track.artist }}</span><span v-if="subtitleMetaLine"> • {{ subtitleMetaLine }}</span>
                  </p>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3 px-5 py-5 sm:px-8 sm:py-6">
              <button
                type="button"
                class="grid h-14 w-14 shrink-0 cursor-pointer place-items-center rounded-full border border-violet-300/30 bg-violet-500/[0.2] text-white shadow-lg shadow-violet-950/45 ring-1 ring-inset ring-white/15 backdrop-blur-md transition hover:border-violet-200/40 hover:bg-violet-500/[0.32] hover:shadow-violet-900/50"
                :aria-label="pageTrackIsLive ? 'Пауза' : 'Воспроизвести'"
                @click="pageTrackIsLive ? togglePlayback() : playHero()"
              >
                <AppIcon
                  class="!h-7 !w-7 text-violet-100"
                  :class="pageTrackIsLive ? '' : 'translate-x-0.5'"
                  :name="pageTrackIsLive ? 'pause' : 'play'"
                />
              </button>

              <TrackArtwork
                :src="track.cover"
                alt=""
                class="hidden h-11 w-11 shrink-0 rounded-md ring-1 ring-inset ring-white/20 sm:block"
              />

              <button
                type="button"
                class="icon-button shrink-0 backdrop-blur-sm"
                :class="shuffleEnabled ? 'bg-white/40 ring-1 ring-white/45' : 'bg-white/25'"
                aria-label="Перемешать"
                @click="toggleShuffle"
              >
                <AppIcon class="!h-6 !w-6" name="shuffle" />
              </button>
              <button
                type="button"
                class="icon-button shrink-0 backdrop-blur-sm transition"
                :class="trackIsFavorite ? 'bg-violet-500/35 ring-1 ring-violet-300/45 text-[#E879F9]' : 'bg-white/25'"
                :aria-label="trackIsFavorite ? 'Убрать из избранного' : 'Добавить в избранное'"
                :disabled="favoriteBusy || !track"
                @click="toggleFavorite"
              >
                <AppIcon class="!h-6 !w-6" name="heart" />
              </button>
              <button
                type="button"
                class="icon-button shrink-0 bg-white/25 backdrop-blur-sm"
                aria-label="Скачать"
              >
                <AppIcon class="!h-6 !w-6" name="download" />
              </button>
              <div ref="heroMenuWrapRef" class="relative shrink-0">
                <button
                  type="button"
                  class="icon-button shrink-0 bg-white/25 backdrop-blur-sm"
                  aria-label="Ещё"
                  aria-haspopup="menu"
                  :aria-expanded="heroMenuOpen"
                  @click="toggleHeroMenu"
                >
                  <span class="text-lg font-bold leading-none tracking-wide text-white/90">···</span>
                </button>
                <div
                  v-if="heroMenuOpen"
                  class="glass-context-menu absolute left-0 top-full z-30 mt-1.5 min-w-[12.5rem] text-left sm:left-auto sm:right-0"
                  role="menu"
                  aria-label="Действия с треком"
                  @click.stop
                >
                  <button
                    type="button"
                    role="menuitem"
                    class="glass-context-menu__item"
                    @click="sharePageTrack"
                  >
                    {{ track?.id ? shareMenuLabel(track.id) : 'Поделиться' }}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="glass-context-menu__item"
                    @click="addPageTrackToQueue"
                  >
                    Добавить в очередь
                  </button>
                </div>
              </div>

              <div class="ms-auto hidden items-center gap-2 text-sm font-medium text-white/70 sm:flex">
                <span>Список</span>
                <AppIcon class="!h-5 !w-5 opacity-80" name="list" />
              </div>
            </div>

            <div class="px-5 pb-2 sm:px-8">
              <div
                class="grid grid-cols-[3rem_minmax(0,1fr)_minmax(5rem,8rem)_4rem] gap-3 border-b border-white/10 pb-2 text-sm font-semibold text-white/55 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(6rem,9rem)_4rem]"
                role="row"
              >
                <span class="flex justify-center ps-2">#</span>
                <span>Название</span>
                <span class="hidden text-right sm:block">Прослушивания</span>
                <span class="text-center" aria-label="Длительность">
                  <AppIcon class="mx-auto !h-5 !w-5 opacity-70" name="timer" />
                </span>
              </div>

              <div
                class="track-table-row group grid w-full grid-cols-[3rem_minmax(0,1fr)_minmax(5rem,8rem)_4rem] gap-3 rounded-xl py-3 text-left transition sm:grid-cols-[3rem_minmax(0,1fr)_minmax(6rem,9rem)_4rem]"
                :class="track && playback.activeTrack.id === track.id ? 'bg-white/10 ring-1 ring-inset ring-white/20 hover:bg-white/14' : 'hover:bg-white/8'"
                role="row"
              >
                <div class="flex w-full items-center justify-center ps-2 self-center">
                  <div class="relative size-9 shrink-0">
                  <span class="absolute inset-0 flex items-center justify-center text-sm tabular-nums text-white/70 transition-opacity group-hover:opacity-0">1</span>
                  <button
                    type="button"
                    class="absolute inset-0 grid cursor-pointer place-items-center rounded-lg bg-white/15 opacity-0 ring-1 ring-white/25 transition hover:bg-white/25 group-hover:opacity-100"
                    :aria-label="pageTrackIsLive ? 'Пауза' : 'Воспроизвести'"
                    @click.stop="onTrackRowPlayColumnClick()"
                  >
                    <AppIcon
                      class="!h-5 !w-5 text-white"
                      :class="pageTrackIsLive ? '' : 'translate-x-px'"
                      :name="pageTrackIsLive ? 'pause' : 'play'"
                    />
                  </button>
                  </div>
                </div>
                <button
                  type="button"
                  class="col-span-3 grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_minmax(5rem,8rem)_4rem] gap-3 text-left sm:grid-cols-[minmax(0,1fr)_minmax(6rem,9rem)_4rem]"
                  @click="onRowActivate"
                >
                  <div class="min-w-0 self-center">
                    <p class="truncate font-semibold text-white">
                      {{ track.title }}
                    </p>
                    <NuxtLink
                      v-if="trackArtistPageId"
                      :to="`/artist/${trackArtistPageId}`"
                      class="block truncate text-sm text-white/65 transition hover:text-white hover:underline"
                      @click.stop
                    >
                      {{ track.artist }}
                    </NuxtLink>
                    <p
                      v-else
                      class="truncate text-sm text-white/65"
                    >
                      {{ track.artist }}
                    </p>
                  </div>
                  <span class="hidden self-center text-right text-sm tabular-nums text-white/75 sm:block">
                    {{ playsFormatted }}
                  </span>
                  <span class="self-center text-center text-sm tabular-nums text-white/85">
                    {{ track.time }}
                  </span>
                </button>
              </div>
            </div>

            <div class="border-t border-white/10 px-5 py-6 text-sm text-white/55 sm:px-8">
              <p v-if="releaseDateFormatted" class="mb-2">
                {{ releaseDateFormatted }}
              </p>
              <p v-if="releaseYear && track.artist" class="leading-relaxed">
                © {{ releaseYear }} {{ track.artist }}
              </p>
              <p v-if="track.title" class="mt-1 leading-relaxed">
                ℗ {{ releaseYear }} {{ track.artist }}
              </p>
            </div>
          </article>
        </template>

        <footer class="glass-panel rounded-[22px] px-7 py-6">
          <h2 class="mb-4 text-xl font-semibold">
            SoundFlow
          </h2>
          <nav class="mb-7 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-white/85">
            <a v-for="link in footerLinks" :key="link" href="#">{{ link }}</a>
          </nav>
          <p class="text-xs text-white/65">
            Сервис SoundFlow может содержать информацию, не предназначенную для несовершеннолетних.
          </p>
          <p class="mt-3 text-xs text-white/65">
            c 2026 SoundFlow team
          </p>
        </footer>
      </section>
    </div>
  </main>
</template>
