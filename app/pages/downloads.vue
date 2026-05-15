<script setup lang="ts">
const { addCurrentToQueue } = useSitePlayerQueueEvents()
import type { UserTrackListItemDto } from '#shared/userTrack'
import { readAudioFileDurationMs } from '../utils/readAudioFileDurationMs'

useSoundflowSeo({
  title: soundflowPageTitle('Загрузки'),
  description:
    'Загруженные треки в SoundFlow: храните свои аудиофайлы в аккаунте, слушайте через плеер и управляйте библиотекой.',
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { user: authUser, refreshUser, pickErrorMessage } = useAuth()
const profileStats = useProfileStatsStore()

const { headerSearchQuery, headerSearchHits, onHeaderSearchPick } = useSoundflowSiteHeaderSearch()
const { showInitialPlayerShell, dismissInitialPlayerShell } = useSitePlayerShellLoading()
const playlistSearchQuery = ref('')

const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)

const rawTracks = ref<UserTrackListItemDto[]>([])

const libraryTracks = useState<UserTrackListItemDto[]>('soundflow-upload-library', () => [])
watch(
  rawTracks,
  (v) => {
    libraryTracks.value = v.length ? v.map(x => ({ ...x })) : []
  },
  { deep: true, immediate: true },
)

const uploadApi = useUserUploadPlayer()!

const {
  currentId: uploadCurrentId,
  isPlaying: uploadIsPlaying,
  displayTime: uploadDisplayTime,
  scProgress: uploadScProgress,
  toggleUploadPlayback,
  selectTrack: playUploadTrack,
  skipNext: skipUploadNext,
  skipPrev: skipUploadPrev,
  onPlayerSeek: seekUpload,
  playFromStart,
  enqueueUserTrack,
  syncPlaybackAfterTrackRemoved,
} = uploadApi

const playback = usePlaybackStore()
const scDeck = useSoundcloudDeck()

/** Пользователь выбрал строку загрузки — иначе в шапке показываем активный SoundCloud из стора. */
const preferUploadPlayer = computed(() => uploadCurrentId.value != null)

const siteTitle = computed(() => {
  if (preferUploadPlayer.value) {
    const t = rawTracks.value.find(x => x.id === uploadCurrentId.value)
    return t?.title ?? '—'
  }
  const sc = playback.activeTrack
  if (sc.permalink_url?.trim())
    return sc.title || '—'
  return rawTracks.value[0]?.title ?? '—'
})

const siteArtist = computed(() => {
  if (preferUploadPlayer.value) {
    const t = rawTracks.value.find(x => x.id === uploadCurrentId.value)
    return t?.artist ?? '—'
  }
  const sc = playback.activeTrack
  if (sc.permalink_url?.trim())
    return sc.artist || '—'
  return rawTracks.value[0]?.artist ?? '—'
})

const siteTime = computed(() => {
  if (preferUploadPlayer.value)
    return uploadDisplayTime.value
  if (playback.activeTrack.permalink_url?.trim() && scDeck.ready.value)
    return scDeck.timeLabel.value
  const t = rawTracks.value[0]
  return t ? formatMmSs(t.durationMs) : '0:00'
})

const siteProgress = computed(() => {
  if (preferUploadPlayer.value)
    return uploadScProgress.value
  const d = scDeck.durationMs.value
  if (!d || !playback.activeTrack.permalink_url?.trim())
    return 0
  return Math.min(1, Math.max(0, scDeck.positionMs.value / d))
})

const siteIsPlaying = computed(() => {
  if (preferUploadPlayer.value)
    return uploadIsPlaying.value
  return scDeck.isPlaying.value
})

const sitePlayerArtistPageId = computed(() => {
  if (preferUploadPlayer.value || uploadCurrentId.value)
    return undefined
  if (!playback.activeTrack.permalink_url?.trim())
    return undefined
  return artistPageIdFromTrack(playback.activeTrack)
})

async function onSiteTogglePlay() {
  if (preferUploadPlayer.value) {
    await toggleUploadPlayback()
    return
  }
  if (playback.activeTrack.permalink_url?.trim()) {
    try {
      await scDeck.ensureWidget()
      await scDeck.toggle()
    }
    catch (e) {
      console.error(e)
    }
    return
  }
  await toggleUploadPlayback()
}

function onSiteSeek(ratio: number) {
  if (preferUploadPlayer.value) {
    seekUpload(ratio)
    return
  }
  if (!playback.activeTrack.permalink_url?.trim())
    return
  const d = scDeck.durationMs.value
  if (!d)
    return
  void scDeck.seekTo(Math.round(ratio * d))
}

function onSiteSkipPrev() {
  if (preferUploadPlayer.value)
    skipUploadPrev()
}

function onSiteSkipNext() {
  if (preferUploadPlayer.value)
    skipUploadNext()
}

function formatMmSs(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r.toString().padStart(2, '0')}`
}

function formatRuDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()))
    return '—'
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

type DisplayRow = UserTrackListItemDto & { date: string; time: string }

const displayRows = computed((): DisplayRow[] =>
  rawTracks.value.map(t => ({
    ...t,
    date: formatRuDate(t.createdAt),
    time: formatMmSs(t.durationMs),
  })),
)

/** Только поле «Трек, альбом…» — поиск в шапке относится к SoundCloud и не должен скрывать загрузки. */
const filteredTracks = computed(() => {
  const q = playlistSearchQuery.value.trim().toLowerCase()
  if (!q)
    return displayRows.value
  return displayRows.value.filter((t) =>
    `${t.title} ${t.artist} ${t.album} ${t.date}`.toLowerCase().includes(q),
  )
})

const openMenuTrackId = ref<number | null>(null)
const deleteModalTrackId = ref<number | null>(null)
const deleteModalBusy = ref(false)
const listError = ref<string | null>(null)
const uploadError = ref<string | null>(null)
const uploadBusy = ref(false)
/** После первого refreshUser на клиенте — не показываем «не вошли» до проверки сессии (SSR/гидрация). */
const sessionChecked = ref(false)

async function loadList() {
  listError.value = null
  if (!authUser.value)
    await refreshUser()
  try {
    rawTracks.value = await $fetch<UserTrackListItemDto[]>('/api/user-tracks', { credentials: 'include' })
  }
  catch (e) {
    rawTracks.value = []
    listError.value = pickErrorMessage(e)
  }
}

function toggleShuffle() {
  transport.toggleShuffle()
}

function cycleRepeat() {
  transport.cycleRepeat()
}

function selectTrack(id: number) {
  void playUploadTrack(id, true)
  closeTrackMenu()
}

function playTrackFromList(id: number) {
  if (uploadCurrentId.value === id && uploadIsPlaying.value) {
    void toggleUploadPlayback()
    return
  }
  void selectTrack(id)
}

function rowPlayColumnIcon(id: number) {
  return uploadCurrentId.value === id && uploadIsPlaying.value ? 'pause' : 'play'
}

function rowListIsCurrent(id: number) {
  return uploadCurrentId.value === id
}

const menuPopupStyle = ref<Record<string, string> | null>(null)

function updateMenuPopupPosition(anchor: HTMLElement) {
  const r = anchor.getBoundingClientRect()
  menuPopupStyle.value = {
    top: `${Math.round(r.bottom + 6)}px`,
    right: `${Math.round(window.innerWidth - r.right)}px`,
  }
}

function toggleTrackMenu(id: number, e: MouseEvent) {
  if (openMenuTrackId.value === id) {
    closeTrackMenu()
    return
  }
  openMenuTrackId.value = id
  const el = e.currentTarget
  if (el instanceof HTMLElement)
    updateMenuPopupPosition(el)
  else
    menuPopupStyle.value = null
}

function menuAddToQueue() {
  const id = openMenuTrackId.value
  if (id != null) {
    enqueueUserTrack(id)
    closeTrackMenu()
  }
}

function menuRemoveFromPlaylist() {
  const id = openMenuTrackId.value
  if (id == null)
    return
  deleteModalTrackId.value = id
  closeTrackMenu()
}

const deleteModalTrackTitle = computed(() => {
  const id = deleteModalTrackId.value
  if (id == null)
    return ''
  return rawTracks.value.find(t => t.id === id)?.title?.trim() || 'этот трек'
})

function closeDeleteModal() {
  if (deleteModalBusy.value)
    return
  deleteModalTrackId.value = null
}

async function confirmDeleteFromModal() {
  const id = deleteModalTrackId.value
  if (id == null)
    return
  uploadError.value = null
  deleteModalBusy.value = true
  try {
    await $fetch(`/api/user-tracks/${id}`, { method: 'DELETE', credentials: 'include' })
    deleteModalTrackId.value = null
    await loadList()
    await syncPlaybackAfterTrackRemoved(id)
    void profileStats.fetchStats()
  }
  catch (e) {
    uploadError.value = pickErrorMessage(e)
  }
  finally {
    deleteModalBusy.value = false
  }
}

function onDeleteModalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && deleteModalTrackId.value != null && !deleteModalBusy.value)
    closeDeleteModal()
}

function closeTrackMenu() {
  openMenuTrackId.value = null
  menuPopupStyle.value = null
}

function repositionOpenMenu() {
  const id = openMenuTrackId.value
  if (id == null)
    return
  const btn = document.querySelector<HTMLElement>(`[data-track-menu="${id}"]`)
  if (btn)
    updateMenuPopupPosition(btn)
}

function onDocPointerDownCloseMenu(e: PointerEvent) {
  if (openMenuTrackId.value == null)
    return
  const t = e.target
  if (!(t instanceof Node))
    return
  if (document.querySelector('.downloads-track-menu-popover')?.contains(t))
    return
  const trigger = document.querySelector(`[data-track-menu="${openMenuTrackId.value}"]`)
  if (trigger?.contains(t))
    return
  closeTrackMenu()
}

async function onUploadFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const fileList = Array.from(input.files ?? [])
  if (!fileList.length) {
    input.value = ''
    return
  }
  if (!authUser.value)
    await refreshUser()
  uploadError.value = null
  uploadBusy.value = true
  try {
    for (const file of fileList) {
      const durationMs = await Promise.race([
        readAudioFileDurationMs(file),
        new Promise<number>(resolve => setTimeout(() => resolve(0), 2000)),
      ])
      const fd = new FormData()
      fd.append('file', file, file.name)
      fd.append('durationMs', String(durationMs))
      const res = await fetch(`${window.location.origin}/api/user-tracks`, {
        method: 'POST',
        body: fd,
        credentials: 'include',
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { statusMessage?: string, message?: string }
        const msg = j.statusMessage || j.message || `Ошибка ${res.status}`
        throw Object.assign(new Error(msg), { data: j })
      }
    }
    playlistSearchQuery.value = ''
    await loadList()
    void profileStats.fetchStats()
  }
  catch (e) {
    uploadError.value = pickErrorMessage(e)
  }
  finally {
    uploadBusy.value = false
    input.value = ''
  }
}

onMounted(async () => {
  dismissInitialPlayerShell()
  await refreshUser()
  sessionChecked.value = true
  if (authUser.value)
    await loadList()
})

/** После входа на этой же странице подтягиваем список (gate раньше блокировал input). */
watch(authUser, (cur, prev) => {
  if (cur && !prev)
    void loadList()
})

function bindMenuRepositionListeners() {
  window.removeEventListener('scroll', repositionOpenMenu, true)
  window.removeEventListener('resize', repositionOpenMenu)
  window.removeEventListener('pointerdown', onDocPointerDownCloseMenu, true)
  const id = openMenuTrackId.value
  if (id == null)
    return
  void nextTick(() => {
    repositionOpenMenu()
    window.addEventListener('scroll', repositionOpenMenu, true)
    window.addEventListener('resize', repositionOpenMenu)
    window.addEventListener('pointerdown', onDocPointerDownCloseMenu, true)
  })
}

watch(openMenuTrackId, bindMenuRepositionListeners)

watch(deleteModalTrackId, (id) => {
  if (!import.meta.client)
    return
  if (id != null)
    document.addEventListener('keydown', onDeleteModalKeydown)
  else
    document.removeEventListener('keydown', onDeleteModalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('scroll', repositionOpenMenu, true)
  window.removeEventListener('resize', repositionOpenMenu)
  window.removeEventListener('pointerdown', onDocPointerDownCloseMenu, true)
  document.removeEventListener('keydown', onDeleteModalKeydown)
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
          :title="siteTitle"
          :artist="siteArtist"
          :time="siteTime"
          :cover-src="preferUploadPlayer ? '' : (playback.activeTrack.cover ?? '')"
          :track-page-id="!uploadCurrentId && playback.activeTrack.permalink_url && playback.activeTrack.id > 0 ? playback.activeTrack.id : undefined"
          :artist-page-id="sitePlayerArtistPageId"
          :progress="siteProgress"
          check-icon-class="text-[#8F36FF]"
          :is-playing="siteIsPlaying"
          :shuffle-enabled="shuffleEnabled"
          :repeat-mode="repeatMode"
          @prev="onSiteSkipPrev"
          @next="onSiteSkipNext"
          @toggle-play="onSiteTogglePlay"
          @seek="onSiteSeek"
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
                  Загрузки
                </p>
                <h1 class="font-[family-name:Montserrat,sans-serif] text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
                  Загруженные
                </h1>
                <p class="text-base font-medium text-white/75 sm:text-lg">
                  <template v-if="authUser">
                    Ваши аудиофайлы в аккаунте (до 25 МБ каждый). Слушайте через плеер выше.
                  </template>
                  <template v-else>
                    Войдите в аккаунт, чтобы загружать и слушать свои треки
                  </template>
                </p>
              </div>

              <template v-if="authUser">
              <p v-if="listError" class="text-sm text-red-200">
                {{ listError }}
              </p>
              <p v-if="uploadError" class="text-sm text-red-200">
                {{ uploadError }}
              </p>

              <div class="flex flex-wrap gap-3 sm:gap-4">
                <button
                  type="button"
                  class="glass-pill inline-flex h-12 cursor-pointer items-center gap-2 px-7 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:px-9 disabled:opacity-50"
                  :disabled="!rawTracks.length"
                  @click="playFromStart"
                >
                  <AppIcon class="!h-6 !w-6" name="play" />
                  <span>Слушать</span>
                </button>
                <label
                  class="glass-pill inline-flex h-12 cursor-pointer items-center gap-2 px-7 text-base font-semibold text-[#9F58FF] transition hover:brightness-110 sm:h-14 sm:px-9"
                  :class="{ 'pointer-events-none opacity-50': uploadBusy }"
                >
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.webm"
                    multiple
                    class="sr-only"
                    tabindex="-1"
                    :disabled="uploadBusy"
                    @change="onUploadFiles"
                  >
                  <AppIcon class="!h-6 !w-6" name="download" />
                  <span>{{ uploadBusy ? 'Загрузка…' : 'Загрузить' }}</span>
                </label>
              </div>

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
                <AppIcon class="!h-7 !w-7 sm:!h-8 sm:!w-8" name="download" />
              </div>
              <div class="space-y-3">
                <h2 class="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Ваши загрузки — в аккаунте
                </h2>
                <p class="text-sm leading-relaxed text-white/75 sm:text-base">
                  После входа вы сможете добавлять аудиофайлы до 25 МБ, слушать их в плеере и управлять списком загрузок.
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
            :columns="6"
            @background-click="closeTrackMenu"
          >
            <template #header>
              <span>#</span>
              <span>Название</span>
              <span>Альбом</span>
              <span>Дата загрузки</span>
              <AppIcon class="!h-5 !w-5 justify-self-center text-white/60" name="timer" />
              <span />
            </template>

            <p v-if="!filteredTracks.length && !displayRows.length" class="px-4 py-10 text-center text-base text-white/60 sm:px-5">
              Пока нет загрузок — нажмите «Загрузить» и выберите аудиофайл (до 25 МБ).
            </p>
            <p v-else-if="!filteredTracks.length" class="px-4 py-10 text-center text-base text-white/60 sm:px-5">
              По запросу ничего не найдено
            </p>

            <div v-else class="track-library-rows">
              <TrackLibraryRow
                v-for="(track, index) in filteredTracks"
                :key="track.id"
                :columns="6"
                :index="index + 1"
                :active="rowListIsCurrent(track.id)"
                :play-icon="rowPlayColumnIcon(track.id)"
                :title="track.title"
                :artist="track.artist"
                @click="playTrackFromList(track.id)"
                @play-click="playTrackFromList(track.id)"
              >
                <span class="track-library-cell">{{ displayAlbumLabel(track.album) }}</span>
                <span class="track-library-cell">{{ track.date }}</span>
                <span class="track-library-cell track-library-cell--center">{{ track.time }}</span>
                <div class="track-library-cell--end" @click.stop>
                  <button
                    type="button"
                    class="player-control !h-9 !w-9 text-lg leading-none text-white/80 hover:text-white"
                    :data-track-menu="String(track.id)"
                    aria-label="Ещё"
                    aria-haspopup="true"
                    :aria-expanded="openMenuTrackId === track.id"
                    @click.stop="toggleTrackMenu(track.id, $event)"
                  >
                    ···
                  </button>
                </div>
              </TrackLibraryRow>
            </div>
          </TrackLibraryTable>
        </section>

        <footer class="glass-panel rounded-[22px] px-7 py-6">
          <h2 class="mb-4 text-xl font-semibold">SoundFlow</h2>
          <nav class="mb-7 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-white/85">
            <a v-for="link in footerLinks" :key="link" href="#">{{ link }}</a>
          </nav>
          <p class="text-xs text-white/65">Сервис SoundFlow может содержать информацию, не предназначенную для несовершеннолетних.</p>
          <p class="mt-3 text-xs text-white/65">c 2026 SoundFlow team</p>
        </footer>
      </section>
    </div>

    <Teleport to="body">
      <div
        v-if="openMenuTrackId !== null && menuPopupStyle"
        class="downloads-track-menu-popover glass-context-menu fixed z-[320] min-w-[12.5rem] text-left"
        :style="menuPopupStyle"
        role="menu"
        @click.stop
      >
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
          @click="menuRemoveFromPlaylist"
        >
          Удалить из плейлиста
        </button>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="deleteModalTrackId !== null"
        class="fixed inset-0 z-[400] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="downloads-delete-modal-title"
        @click.self="closeDeleteModal"
      >
        <div
          class="glass-panel w-full max-w-[min(100%,420px)] rounded-[22px] border border-white/18 px-6 py-6 shadow-2xl shadow-black/40 sm:px-8 sm:py-7"
          @click.stop
        >
          <h2
            id="downloads-delete-modal-title"
            class="font-[family-name:Montserrat,sans-serif] text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            Удалить трек?
          </h2>
          <p class="mt-3 text-base leading-relaxed text-white/75">
            «{{ deleteModalTrackTitle }}» будет удалён из загрузок без возможности восстановления.
          </p>
          <div class="mt-7 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              class="glass-pill inline-flex h-11 min-w-[7.5rem] cursor-pointer items-center justify-center px-6 text-sm font-semibold text-white/90 transition hover:brightness-110 disabled:pointer-events-none disabled:opacity-45 sm:h-12 sm:text-base"
              :disabled="deleteModalBusy"
              @click="closeDeleteModal"
            >
              Отмена
            </button>
            <button
              type="button"
              class="glass-pill inline-flex h-11 min-w-[7.5rem] cursor-pointer items-center justify-center border border-red-400/35 bg-red-500/15 px-6 text-sm font-semibold text-red-100 transition hover:brightness-110 disabled:pointer-events-none disabled:opacity-45 sm:h-12 sm:text-base"
              :disabled="deleteModalBusy"
              @click="confirmDeleteFromModal"
            >
              {{ deleteModalBusy ? 'Удаление…' : 'Удалить' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </main>
</template>
