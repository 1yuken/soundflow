<script setup lang="ts">
import { type SoundcloudPlaylistSummary, type SoundcloudQueueTrack, collectTrackGenreLabels, formatSoundcloudGenreRu } from '../../composables/useSoundcloudWidgetPlayback'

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

const EMPTY: SoundcloudQueueTrack = {
  id: 0,
  title: '',
  artist: '',
  album: '',
  time: '0:00',
  permalink_url: '',
  cover: '',
}

const playlist = ref<SoundcloudPlaylistSummary | null>(null)
const playlistTracks = ref<SoundcloudQueueTrack[]>([])
const loadError = ref<string | null>(null)
const pageBusy = ref(true)

const scDeck = useSoundcloudDeck()
const playback = usePlaybackStore()
const { preferUploadPlayer, uploadTrackMeta, uploadPlayer } = useUserUploadPlayerIfActive()
const currentTrackId = ref(0)
const scPlayForced = ref(false)
const scAutoPlayNext = ref(false)
const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)
const playbackFlow = usePlaybackFlowStore()

function resolveTrack(id: number): SoundcloudQueueTrack | null {
  if (!id)
    return null
  return playlistTracks.value.find(t => t.id === id) ?? null
}

const { addCurrentToQueue, addTrackToQueue } = useSitePlayerQueueEvents(() => playerBarTrack.value)
const { shareTrack, shareMenuLabel } = useShareTrackLinkFeedback()

const heroMenuOpen = ref(false)
const heroMenuWrapRef = ref<HTMLElement | null>(null)
const openRowMenuTrackId = ref<number | null>(null)

function toggleHeroMenu(e: Event) {
  e.stopPropagation()
  heroMenuOpen.value = !heroMenuOpen.value
  openRowMenuTrackId.value = null
}

function closeHeroMenu() {
  heroMenuOpen.value = false
}

function closeRowMenu() {
  openRowMenuTrackId.value = null
}

async function shareHeroTrack() {
  const id = playerBarTrack.value.id
  if (id > 0)
    await shareTrack(id)
  closeHeroMenu()
}

function addHeroTrackToQueue() {
  const t = playerBarTrack.value
  if (t.id)
    addTrackToQueue(t)
  closeHeroMenu()
}

function toggleRowMenu(trackId: number, e: Event) {
  e.stopPropagation()
  openRowMenuTrackId.value = openRowMenuTrackId.value === trackId ? null : trackId
  heroMenuOpen.value = false
}

async function shareRowTrack(trackId: number) {
  await shareTrack(trackId)
  closeRowMenu()
}

function addRowTrackToQueue(t: SoundcloudQueueTrack) {
  addTrackToQueue(t)
  closeRowMenu()
}

function onPageMenuPointerDown(e: PointerEvent) {
  const target = e.target as Node
  const heroRoot = heroMenuWrapRef.value
  if (heroRoot && heroMenuOpen.value && !heroRoot.contains(target))
    closeHeroMenu()
  if (openRowMenuTrackId.value != null) {
    const el = target instanceof Element ? target : null
    if (!el?.closest('[data-track-row-menu]'))
      closeRowMenu()
  }
}

const playerBarTrack = computed((): SoundcloudQueueTrack => {
  const list = playlistTracks.value
  const active = playback.activeTrack
  const activeId = active.id
  const activeInList = activeId > 0 && list.some(t => t.id === activeId)
  if (activeId > 0 && !activeInList && active.permalink_url?.trim())
    return active
  const cur = currentTrackId.value
  if (cur) {
    const t = list.find(x => x.id === cur)
    if (t?.permalink_url)
      return t
  }
  return list[0] ?? EMPTY
})

/** При лайке с плейлиста в избранное уходит название плейлиста как «альбом». */
function withPlaylistAlbumContext(t: SoundcloudQueueTrack): SoundcloudQueueTrack {
  const pl = playlist.value
  const plTitle = pl?.title?.trim()
  if (!plTitle || plTitle === '—')
    return t
  return {
    ...t,
    album: plTitle,
    cover: t.cover?.trim() || pl.cover || t.cover,
  }
}

function heroFavoriteTrack(): SoundcloudQueueTrack | null {
  const t = playerBarTrack.value
  if (!t.id || !t.permalink_url?.trim())
    return null
  return withPlaylistAlbumContext(t)
}

const { isFavorite: heroTrackIsFavorite, toggleFavorite: toggleHeroFavorite, busy: favoriteBusy } = useFavoriteHeart(heroFavoriteTrack)

const favoriteStore = useFavoriteTracksStore()
const { user: authUser } = useAuth()

function rowTrackIsFavorite(t: SoundcloudQueueTrack) {
  return favoriteStore.isFavorite(t.id)
}

async function toggleRowFavorite(t: SoundcloudQueueTrack) {
  if (!t.permalink_url?.trim())
    return
  if (!authUser.value) {
    await navigateTo('/login')
    return
  }
  await favoriteStore.toggleFromQueueTrack(withPlaylistAlbumContext(t))
}

watch(currentTrackId, (id, prev) => {
  if (!id)
    return
  const t = resolveTrack(id)
  if (!t?.permalink_url)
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
  else if (prev !== undefined && prev !== 0) {
    autoplay = scDeck.isPlaying.value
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
  currentTrackId.value = 0
  const id = Number.parseInt(String(route.params.id), 10)
  if (!Number.isFinite(id) || id <= 0) {
    playlist.value = null
    playlistTracks.value = []
    loadError.value = 'Некорректная ссылка'
    pageBusy.value = false
    return
  }
  try {
    const { playlist: pl, tracks } = await fetchSoundcloudPlaylistDetail(id)
    if (!pl) {
      playlist.value = null
      playlistTracks.value = []
      loadError.value = 'Плейлист не найден'
      pageBusy.value = false
      return
    }
    playlist.value = pl
    playlistTracks.value = tracks
  }
  catch (e) {
    loadError.value = e instanceof Error ? e.message : 'Не удалось загрузить плейлист'
  }
  finally {
    pageBusy.value = false
  }
}

const playlistGenreChips = computed(() => collectTrackGenreLabels(playlistTracks.value, 16))

const subtitleLine = computed(() => {
  const p = playlist.value
  if (!p)
    return ''
  const bits = [p.curator]
  if (p.trackCount > 0)
    bits.push(`${new Intl.NumberFormat('ru-RU').format(p.trackCount)} треков`)
  return bits.join(' • ')
})

function formatPlays(n: number) {
  return new Intl.NumberFormat('ru-RU').format(n)
}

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
  const list = playlistTracks.value
  const bar = playerBarTrack.value
  if (bar.id && list.some(t => t.id === bar.id) && playback.activeTrack.id !== bar.id) {
    scPlayForced.value = true
    currentTrackId.value = bar.id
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

const { playTrack } = usePlaySoundcloudTrack({
  listTracks: playlistTracks,
  currentTrackId,
  scPlayForced,
  scAutoPlayNext,
})

const { playQueuedTrack } = usePlayQueuedTrack({ currentTrackId, listTracks: playlistTracks })

const { skipNext, skipPrev, advanceOnNaturalEnd } = useQueueNavigation(
  playlistTracks,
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
  const list = playlistTracks.value
  if (list.length <= 1 && transport.repeatMode === 1) {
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
  document.addEventListener('pointerdown', onPageMenuPointerDown, true)
})

onUnmounted(() => {
  playbackFlow.setOnSoundcloudTrackEnded(null)
  document.removeEventListener('pointerdown', onPageMenuPointerDown, true)
})

function playTop() {
  const list = playlistTracks.value
  const first = list[0]
  if (!first?.permalink_url)
    return
  if (currentTrackId.value === first.id) {
    void scDeck.ensureWidget()
      .then(() => {
        playback.setActiveTrack(first)
        return void scDeck.loadTrack(first.permalink_url, {
          autoPlay: true,
          durationMsHint: first.durationMs,
          forceReload: true,
        })
      })
      .catch((e) => {
        console.error(e)
      })
    return
  }
  scPlayForced.value = true
  currentTrackId.value = first.id
}

function playTrackFromList(t: SoundcloudQueueTrack) {
  if (!t.permalink_url)
    return
  if (playback.activeTrack.id === t.id && scDeck.isPlaying.value) {
    void togglePlayback()
    return
  }
  if (currentTrackId.value === t.id && !scDeck.isPlaying.value) {
    void scDeck.ensureWidget()
      .then(() => scDeck.play())
      .catch((e) => {
        console.error(e)
      })
    return
  }
  scPlayForced.value = true
  currentTrackId.value = t.id
}

function rowPlayColumnIcon(t: SoundcloudQueueTrack) {
  return playback.activeTrack.id === t.id && scDeck.isPlaying.value ? 'pause' : 'play'
}

function rowListIsCurrent(t: SoundcloudQueueTrack) {
  return playback.activeTrack.id === t.id
}

const playlistContextLive = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return false
  const list = playlistTracks.value
  const aid = playback.activeTrack.id
  if (!aid || !scDeck.isPlaying.value)
    return false
  return list.some(t => t.id === aid)
})

useSoundflowSeo({
  title: () => {
    const p = playlist.value
    return p?.title ? soundflowPageTitle(p.title) : soundflowPageTitle('Плейлист')
  },
  description: () => {
    const p = playlist.value
    if (!p?.title)
      return 'Плейлист на SoundFlow — слушайте подборку треков в плеере.'
    const bits = [`Плейлист «${p.title}» на SoundFlow`]
    if (p.curator && p.curator !== '—')
      bits.push(`автор: ${p.curator}`)
    if (p.trackCount > 0)
      bits.push(`${new Intl.NumberFormat('ru-RU').format(p.trackCount)} треков`)
    return `${bits.join('. ')}.`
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

        <template v-else-if="playlist">
          <article class="glass-panel overflow-hidden rounded-[22px]">
            <div
              class="relative border-b border-white/10 bg-gradient-to-b from-[#1c2740]/95 to-[#101727]/40 px-5 pb-8 pt-8 sm:px-8 sm:pb-10 sm:pt-10"
            >
              <div class="flex flex-col gap-8 lg:flex-row lg:items-end lg:gap-10">
                <TrackArtwork
                  :src="playlist.cover"
                  alt=""
                  class="mx-auto aspect-square w-full max-w-[min(100%,280px)] shrink-0 rounded-2xl object-cover shadow-2xl shadow-black/40 ring-1 ring-inset ring-white/15 sm:max-w-[320px] lg:mx-0 lg:max-w-[280px]"
                />
                <div class="min-w-0 flex-1 space-y-3 lg:pb-1">
                  <p class="text-sm font-semibold uppercase tracking-wide text-white/60">
                    Плейлист
                  </p>
                  <h1 class="font-[family-name:Montserrat,sans-serif] text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                    {{ playlist.title }}
                  </h1>
                  <p class="max-w-3xl text-base leading-snug text-white/75 sm:text-lg">
                    {{ subtitleLine }}
                  </p>
                  <div v-if="playlistGenreChips.length" class="flex flex-wrap gap-2 pt-1">
                    <span
                      v-for="g in playlistGenreChips"
                      :key="g"
                      class="rounded-full border border-violet-300/35 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-100/95 backdrop-blur-sm"
                    >{{ g }}</span>
                  </div>
                  <p v-if="playlist.description" class="max-w-3xl text-sm leading-relaxed text-white/60 line-clamp-4">
                    {{ playlist.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }}
                  </p>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3 px-5 py-5 sm:px-8 sm:py-6">
              <button
                v-if="playlistTracks.length"
                type="button"
                class="grid h-14 w-14 shrink-0 cursor-pointer place-items-center rounded-full border border-violet-300/30 bg-violet-500/[0.2] text-white shadow-lg shadow-violet-950/45 ring-1 ring-inset ring-white/15 backdrop-blur-md transition hover:border-violet-200/40 hover:bg-violet-500/[0.32] hover:shadow-violet-900/50"
                :aria-label="playlistContextLive ? 'Пауза' : 'Воспроизвести'"
                @click="playlistContextLive ? togglePlayback() : playTop()"
              >
                <AppIcon
                  class="!h-7 !w-7 text-violet-100"
                  :class="playlistContextLive ? '' : 'translate-x-0.5'"
                  :name="playlistContextLive ? 'pause' : 'play'"
                />
              </button>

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
                :class="heroTrackIsFavorite ? 'bg-violet-500/35 ring-1 ring-violet-300/45 text-[#E879F9]' : 'bg-white/25'"
                :aria-label="heroTrackIsFavorite ? 'Убрать трек из избранного' : 'Добавить текущий трек в избранное'"
                :disabled="favoriteBusy || !playlistTracks.length"
                @click="toggleHeroFavorite"
              >
                <AppIcon class="!h-6 !w-6" name="heart" />
              </button>
              <div ref="heroMenuWrapRef" class="relative shrink-0">
                <button
                  type="button"
                  class="icon-button shrink-0 bg-white/25 backdrop-blur-sm"
                  aria-label="Ещё"
                  aria-haspopup="menu"
                  :aria-expanded="heroMenuOpen"
                  :disabled="!playerBarTrack.id"
                  @click="toggleHeroMenu"
                >
                  <span class="text-lg font-bold leading-none tracking-wide text-white/90">···</span>
                </button>
                <div
                  v-if="heroMenuOpen && playerBarTrack.id"
                  class="glass-context-menu absolute left-0 top-full z-30 mt-1.5 min-w-[12.5rem] text-left sm:left-auto sm:right-0"
                  role="menu"
                  aria-label="Действия с треком"
                  @click.stop
                >
                  <button
                    type="button"
                    role="menuitem"
                    class="glass-context-menu__item"
                    @click="shareHeroTrack"
                  >
                    {{ shareMenuLabel(playerBarTrack.id) }}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="glass-context-menu__item"
                    @click="addHeroTrackToQueue"
                  >
                    Добавить в очередь
                  </button>
                </div>
              </div>
            </div>

            <div class="px-5 pb-2 sm:px-8">
              <div
                class="grid grid-cols-[3rem_minmax(0,1fr)_minmax(5rem,8rem)_4rem_2.5rem_2.5rem] gap-3 border-b border-white/10 pb-2 text-sm font-semibold text-white/55 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(6rem,9rem)_4rem_2.5rem_2.5rem]"
                role="row"
              >
                <span class="flex justify-center ps-2">#</span>
                <span>Название</span>
                <span class="hidden text-right sm:block">Прослушивания</span>
                <span class="text-center" aria-label="Длительность">
                  <AppIcon class="mx-auto !h-5 !w-5 opacity-70" name="timer" />
                </span>
                <span class="sr-only">Избранное</span>
                <span class="sr-only">Ещё</span>
              </div>

              <div
                v-for="(t, index) in playlistTracks"
                :key="t.id"
                class="track-table-row group grid grid-cols-[3rem_minmax(0,1fr)_minmax(5rem,8rem)_4rem_2.5rem_2.5rem] gap-3 rounded-xl py-3 text-left transition sm:grid-cols-[3rem_minmax(0,1fr)_minmax(6rem,9rem)_4rem_2.5rem_2.5rem]"
                :class="rowListIsCurrent(t) ? 'bg-violet-500/12 ring-1 ring-inset ring-violet-400/25 hover:bg-violet-500/16' : 'hover:bg-white/8'"
                role="row"
              >
                <div class="flex w-full items-center justify-center ps-2 self-center">
                  <div class="relative size-9 shrink-0">
                  <span class="absolute inset-0 flex items-center justify-center text-sm tabular-nums text-white/70 transition-opacity group-hover:opacity-0">{{ index + 1 }}</span>
                  <button
                    type="button"
                    class="absolute inset-0 grid cursor-pointer place-items-center rounded-lg bg-violet-500/30 opacity-0 ring-1 ring-violet-300/40 transition hover:bg-violet-500/45 group-hover:opacity-100"
                    :aria-label="rowPlayColumnIcon(t) === 'pause' ? 'Пауза' : 'Воспроизвести'"
                    @click.stop="playTrackFromList(t)"
                  >
                    <AppIcon
                      class="!h-5 !w-5 text-white"
                      :class="rowPlayColumnIcon(t) === 'pause' ? '' : 'translate-x-px'"
                      :name="rowPlayColumnIcon(t)"
                    />
                  </button>
                  </div>
                </div>
                <NuxtLink
                  :to="`/track/${t.id}`"
                  class="col-span-3 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(5rem,8rem)_4rem] gap-3 text-left no-underline text-inherit transition hover:text-white sm:grid-cols-[minmax(0,1fr)_minmax(6rem,9rem)_4rem]"
                >
                  <div class="min-w-0 self-center">
                    <p class="truncate font-semibold text-white">
                      {{ t.title }}
                    </p>
                    <p class="truncate text-sm text-white/65">
                      {{ t.artist }}
                    </p>
                    <p v-if="t.genre" class="truncate text-xs text-violet-200/80">
                      {{ formatSoundcloudGenreRu(t.genre) }}
                    </p>
                  </div>
                  <span class="hidden self-center text-right text-sm tabular-nums text-white/75 sm:block">
                    {{ t.playbackCount != null ? formatPlays(t.playbackCount) : '—' }}
                  </span>
                  <span class="self-center text-center text-sm tabular-nums text-white/85">
                    {{ t.time }}
                  </span>
                </NuxtLink>
                <button
                  type="button"
                  class="grid size-8 cursor-pointer place-items-center self-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-[#E879F9]"
                  :class="{ 'text-[#E879F9]': rowTrackIsFavorite(t) }"
                  :aria-label="rowTrackIsFavorite(t) ? 'Убрать из избранного' : 'В избранное'"
                  :disabled="favoriteStore.actionBusy"
                  @click.stop="toggleRowFavorite(t)"
                >
                  <AppIcon class="!h-4 !w-4" name="heart" />
                </button>
                <div
                  data-track-row-menu
                  class="relative flex items-center justify-center self-center"
                >
                  <button
                    type="button"
                    class="player-control !h-9 !w-9 text-lg leading-none text-white/80 hover:text-white"
                    :aria-label="openRowMenuTrackId === t.id ? 'Закрыть меню' : 'Ещё'"
                    :aria-expanded="openRowMenuTrackId === t.id"
                    aria-haspopup="true"
                    @click.stop="toggleRowMenu(t.id, $event)"
                  >
                    ···
                  </button>
                  <div
                    v-if="openRowMenuTrackId === t.id"
                    class="glass-context-menu absolute right-0 top-full z-30 mt-1.5 min-w-[12.5rem] text-left"
                    role="menu"
                    @click.stop
                  >
                    <button
                      type="button"
                      role="menuitem"
                      class="glass-context-menu__item"
                      @click="shareRowTrack(t.id)"
                    >
                      {{ shareMenuLabel(t.id) }}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="glass-context-menu__item"
                      @click="addRowTrackToQueue(t)"
                    >
                      Добавить в очередь
                    </button>
                  </div>
                </div>
              </div>

              <p v-if="!playlistTracks.length && !pageBusy" class="py-8 text-center text-sm text-white/60">
                В плейлисте нет треков с полными метаданными для воспроизведения здесь.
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
