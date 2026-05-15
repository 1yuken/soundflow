<script setup lang="ts">
import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'

useSoundflowSeo({
  title: soundflowPageTitle('Мне нравится'),
  description:
    'Плейлист «Мне нравится» в SoundFlow: сохранённые треки с SoundCloud, поиск по избранному и воспроизведение в один клик.',
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { user: authUser, refreshUser } = useAuth()
const favoriteStore = useFavoriteTracksStore()
const { tracks: favoriteRows, queueTracks, loading: favoritesLoading, listError } = storeToRefs(favoriteStore)

const sessionChecked = ref(false)

const { headerSearchQuery, headerSearchHits, onHeaderSearchPick } = useSoundflowSiteHeaderSearch()
const { showInitialPlayerShell, dismissInitialPlayerShell } = useSitePlayerShellLoading()
const playlistSearchQuery = ref('')

/** Только фильтр таблицы плейлиста — не меняет трек в плеере при вводе. */
const playlistFilteredTracks = computed((): SoundcloudQueueTrack[] => {
  const q = playlistSearchQuery.value.trim().toLowerCase()
  const list = queueTracks.value
  if (!q)
    return list
  return list.filter(t =>
    `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q),
  )
})

const EMPTY: SoundcloudQueueTrack = {
  id: 0,
  title: '',
  artist: '',
  album: '',
  time: '0:00',
  permalink_url: '',
  cover: '',
}

const scDeck = useSoundcloudDeck()
const playback = usePlaybackStore()
const playbackFlow = usePlaybackFlowStore()
const currentTrackId = ref(0)
const scPlayForced = ref(false)
const scAutoPlayNext = ref(false)
const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)
const openMenuTrackId = ref<number | null>(null)
const removeBusyId = ref<number | null>(null)

const { preferUploadPlayer, uploadTrackMeta, uploadPlayer } = useUserUploadPlayerIfActive()

function resolveTrack(id: number): SoundcloudQueueTrack | null {
  if (!id)
    return null
  return queueTracks.value.find(t => t.id === id) ?? null
}

const playerBarTrack = computed((): SoundcloudQueueTrack => {
  const active = playback.activeTrack
  if (active.id && active.permalink_url?.trim()) {
    const fresh = queueTracks.value.find(t => t.id === active.id)
    return fresh ?? active
  }
  const cur = currentTrackId.value
  if (cur) {
    const t = queueTracks.value.find(x => x.id === cur)
    if (t?.permalink_url)
      return t
  }
  return queueTracks.value[0] ?? EMPTY
})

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

/** Сброс выбора только если трек убрали из избранного, не при фильтрации поиска. */
watch(queueTracks, (list) => {
  if (!list.length) {
    currentTrackId.value = 0
    return
  }
  if (!list.some(t => t.id === currentTrackId.value))
    currentTrackId.value = list[0]!.id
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

const displayTime = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.displayTime.value
  if (playerBarTrack.value.id && scDeck.ready.value)
    return scDeck.timeLabel.value
  return playerBarTrack.value.time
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

const favoritesSubtitle = computed(() => {
  if (!authUser.value)
    return 'Войдите, чтобы сохранять треки с SoundCloud'
  const n = favoriteRows.value.length
  if (!n)
    return 'Сохраняйте треки с SoundCloud — они появятся в этом плейлисте'
  const mod10 = n % 10
  const mod100 = n % 100
  let word = 'треков'
  if (mod10 === 1 && mod100 !== 11)
    word = 'трек'
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    word = 'трека'
  return `${n} ${word} в избранном`
})

async function togglePlayback() {
  if (preferUploadPlayer.value && uploadPlayer) {
    await uploadPlayer.toggleUploadPlayback()
    return
  }
  if (!playerBarTrack.value?.id)
    return
  const bar = playerBarTrack.value
  if (bar.id && queueTracks.value.some(t => t.id === bar.id) && playback.activeTrack.id !== bar.id) {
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

function onPlayerSeek(ratio: number) {
  if (preferUploadPlayer.value && uploadPlayer) {
    uploadPlayer.onPlayerSeek(ratio)
    return
  }
  const d = scDeck.durationMs.value
  if (!d || d <= 0)
    return
  void scDeck.seekTo(Math.round(ratio * d)).catch((e) => {
    console.error(e)
  })
}

function toggleShuffle() {
  transport.toggleShuffle()
}

function cycleRepeat() {
  transport.cycleRepeat()
}

const { playTrack } = usePlaySoundcloudTrack({
  listTracks: playlistFilteredTracks,
  currentTrackId,
  scPlayForced,
  scAutoPlayNext,
})

const { addCurrentToQueue, addTrackToQueue } = usePlaybackQueueUi(() => playerBarTrack.value)
const { shareTrack, shareMenuLabel } = useShareTrackLinkFeedback()
const { playQueuedTrack } = usePlayQueuedTrack({ currentTrackId, listTracks: playlistFilteredTracks })

const { skipNext, skipPrev, advanceOnNaturalEnd } = useQueueNavigation(
  playlistFilteredTracks,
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
  const list = playlistFilteredTracks.value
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

onMounted(async () => {
  dismissInitialPlayerShell()
  playbackFlow.setOnSoundcloudTrackEnded(handleSoundcloudNaturalEnd)
  await refreshUser()
  sessionChecked.value = true
  if (authUser.value)
    await favoriteStore.fetchList()
})

onUnmounted(() => {
  playbackFlow.setOnSoundcloudTrackEnded(null)
})

watch(authUser, async (cur, prev) => {
  if (cur && !prev)
    await favoriteStore.fetchList()
  if (!cur)
    favoriteStore.reset()
})

function playPlaylistFromStart() {
  const list = playlistFilteredTracks.value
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

function menuAddToQueue() {
  const id = openMenuTrackId.value
  if (id == null)
    return
  const row = favoriteRows.value.find(r => r.id === id)
  if (row) {
    addTrackToQueue(favoriteDtoToQueueTrack(row))
    closeTrackMenu()
  }
}

async function menuShareTrack(scTrackId: number) {
  await shareTrack(scTrackId)
  closeTrackMenu()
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

function rowIdForQueueTrack(t: SoundcloudQueueTrack) {
  return favoriteRows.value.find(r => r.soundcloudTrackId === t.id)?.id ?? null
}

function toggleTrackMenu(rowId: number) {
  openMenuTrackId.value = openMenuTrackId.value === rowId ? null : rowId
}

function closeTrackMenu() {
  openMenuTrackId.value = null
}

async function removeFromFavorites(rowId: number) {
  removeBusyId.value = rowId
  closeTrackMenu()
  await favoriteStore.removeByRowId(rowId)
  removeBusyId.value = null
}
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

        <section class="glass-panel rounded-[22px] px-5 py-5 sm:px-8">
          <div class="grid gap-8 lg:grid-cols-[minmax(0,280px)_1fr] lg:items-center lg:gap-10">
            <img
              class="mx-auto aspect-square w-full max-w-[min(100%,280px)] rounded-2xl object-cover shadow-2xl shadow-black/30 ring-1 ring-inset ring-white/15 sm:max-w-[300px] lg:mx-0"
              src="/img/favorite.png"
              alt=""
            >

            <div class="min-w-0 space-y-5 sm:space-y-6">
              <div class="space-y-2 sm:space-y-3">
                <p class="text-sm font-semibold uppercase tracking-wide text-white/60">
                  Плейлист
                </p>
                <h1 class="font-[family-name:Montserrat,sans-serif] text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
                  Мне нравится
                </h1>
                <p class="text-base font-medium text-white/75 sm:text-lg">
                  {{ favoritesSubtitle }}
                </p>
              </div>

              <template v-if="authUser">
                <p v-if="listError" class="text-sm text-red-200">
                  {{ listError }}
                </p>

                <button
                  type="button"
                  class="glass-pill inline-flex h-12 cursor-pointer items-center gap-2 px-7 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:px-9 disabled:opacity-50"
                  :disabled="!playlistFilteredTracks.length || favoritesLoading"
                  @click="playPlaylistFromStart"
                >
                  <AppIcon class="!h-6 !w-6" name="play" />
                  <span>Слушать</span>
                </button>

                <label class="glass-pill flex h-12 w-full max-w-full items-center gap-3 px-4 sm:h-14 sm:px-5">
                  <AppIcon class="shrink-0 text-white" name="search" />
                  <input
                    v-model="playlistSearchQuery"
                    class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/80 sm:text-base"
                    placeholder="Трек, альбом, исполнитель"
                    type="search"
                  >
                  <button
                    v-show="playlistSearchQuery.length > 0"
                    type="button"
                    class="grid shrink-0 cursor-pointer place-items-center rounded-full p-1 text-white transition hover:bg-white/15 hover:text-white"
                    aria-label="Очистить поиск"
                    @click="playlistSearchQuery = ''"
                  >
                    <AppIcon class="!h-6 !w-6" name="search-clear" />
                  </button>
                </label>
              </template>
            </div>
          </div>

          <section
            v-if="sessionChecked && !authUser"
            class="mt-8 rounded-[22px] border border-violet-300/25 bg-[linear-gradient(145deg,rgb(139_92_246/0.18),rgb(255_255_255/0.04))] px-5 py-8 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] backdrop-blur-md sm:mt-10 sm:px-8 sm:py-10"
          >
            <div class="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
              <div
                class="grid size-14 place-items-center rounded-2xl border border-violet-300/30 bg-violet-500/20 text-[#E9D5FF] sm:size-16"
                aria-hidden="true"
              >
                <AppIcon class="!h-7 !w-7 sm:!h-8 sm:!w-8" name="heart" />
              </div>
              <div class="space-y-3">
                <h2 class="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Избранное — в вашем аккаунте
                </h2>
                <p class="text-sm leading-relaxed text-white/75 sm:text-base">
                  После входа вы сможете сохранять треки с SoundCloud и слушать их в одном плейлисте.
                </p>
              </div>
              <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
                <NuxtLink
                  class="glass-pill inline-flex h-12 items-center justify-center px-8 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:min-w-[9rem]"
                  to="/login"
                >
                  Вход
                </NuxtLink>
                <NuxtLink
                  class="glass-pill inline-flex h-12 items-center justify-center px-8 text-base font-semibold text-[#E9D5FF] transition hover:brightness-110 sm:h-14 sm:min-w-[11rem]"
                  to="/register"
                >
                  Регистрация
                </NuxtLink>
              </div>
            </div>
          </section>

          <TrackLibraryTable
            v-if="authUser"
            @background-click="closeTrackMenu"
          >
            <template #header>
              <span>#</span>
              <span>Название</span>
              <span>Альбом</span>
              <AppIcon class="!h-5 !w-5 justify-self-center text-white/60" name="timer" />
              <span />
            </template>

            <p
              v-if="favoritesLoading"
              class="px-4 py-10 text-center text-base text-white/60 sm:px-5"
            >
              Загрузка…
            </p>
            <p
              v-else-if="!queueTracks.length"
              class="px-4 py-10 text-center text-base text-white/60 sm:px-5"
            >
              Пока нет избранных треков — нажмите сердечко на странице трека или в плейлисте.
            </p>
            <p
              v-else-if="!playlistFilteredTracks.length"
              class="px-4 py-10 text-center text-base text-white/60 sm:px-5"
            >
              По запросу ничего не найдено
            </p>

            <div v-else class="track-library-rows">
              <TrackLibraryRow
                v-for="(track, index) in playlistFilteredTracks"
                :key="track.id"
                :index="index + 1"
                :active="rowListIsCurrent(track)"
                :play-icon="rowPlayColumnIcon(track)"
                :title="track.title"
                :artist="track.artist"
                :cover-src="track.cover"
                @click="playTrackFromList(track)"
                @play-click="playTrackFromList(track)"
              >
                <span class="track-library-cell">{{ displayAlbumLabel(track.album) }}</span>
                <span class="track-library-cell track-library-cell--center">{{ track.time }}</span>
                <div class="track-library-cell--end" @click.stop>
                  <div
                    v-if="rowIdForQueueTrack(track) != null"
                    class="relative shrink-0"
                  >
                    <button
                      type="button"
                      class="player-control !h-9 !w-9 text-lg leading-none text-white/80 hover:text-white"
                      :aria-label="openMenuTrackId === rowIdForQueueTrack(track) ? 'Закрыть меню' : 'Ещё'"
                      :aria-expanded="openMenuTrackId === rowIdForQueueTrack(track)"
                      aria-haspopup="true"
                      :disabled="removeBusyId === rowIdForQueueTrack(track)"
                      @click.stop="toggleTrackMenu(rowIdForQueueTrack(track)!)"
                    >
                      ···
                    </button>
                    <div
                      v-if="openMenuTrackId === rowIdForQueueTrack(track)"
                      class="glass-context-menu absolute right-0 top-full z-30 mt-1.5 min-w-[12.5rem] text-left"
                      role="menu"
                      @click.stop
                    >
                      <button
                        type="button"
                        role="menuitem"
                        class="glass-context-menu__item"
                        @click="menuShareTrack(track.id)"
                      >
                        {{ shareMenuLabel(track.id) }}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        class="glass-context-menu__item"
                        @click="menuAddToQueue"
                      >
                        Добавить в очередь
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        class="glass-context-menu__item"
                        :disabled="removeBusyId === rowIdForQueueTrack(track)"
                        @click="removeFromFavorites(rowIdForQueueTrack(track)!)"
                      >
                        {{ removeBusyId === rowIdForQueueTrack(track) ? 'Удаление…' : 'Удалить из избранного' }}
                      </button>
                    </div>
                  </div>
                </div>
              </TrackLibraryRow>
            </div>
          </TrackLibraryTable>
        </section>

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