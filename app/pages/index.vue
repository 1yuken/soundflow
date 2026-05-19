<script setup lang="ts">
import type { SoundcloudPlaylistSummary, SoundcloudQueueTrack, SoundcloudUserSummary } from '../composables/useSoundcloudWidgetPlayback'

useSoundflowSeo({
  title: soundflowPageTitle('Главная'),
  description:
    'Главная SoundFlow: подборки для вас, новинки и тренды. Ищите треки, артистов и плейлисты, слушайте через встроенный плеер.',
})

const tabs = ['Для вас', 'Новинки', 'Тренды']

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { headerSearchQuery, apiSearchTracks } = useSoundcloudHeaderApiSearch()
const { user: authUser } = useAuth()

const forYouSectionTitle = computed(() => {
  const name = authUser.value?.displayName?.trim()
  if (name)
    return `Только для тебя, ${name}`
  return 'Только для тебя'
})

/**
 * Русскоязычные и RU-фокус запросы (~70% выборки): дрифт-фонк, TikTok-ориентированные строки (отдельного жанра «TikTok» в API нет — только поиск),
 * SoundCloud / lo-fi rap, trap, русские чарты.
 */
const HOME_QUERIES_RU = [
  'drift phonk',
  'tiktok drift phonk',
  'tiktok viral russia',
  'russian tiktok phonk',
  'aggressive phonk',
  'brazil drift phonk',
  'dark phonk',
  'soundcloud rap',
  'cloud rap distorted',
  'underground soundcloud rap',
  'lofi rap',
  'melodic rap distorted',
  'mumble rap',
  'electronic trap',
  'trap edm',
  'future bass trap',
  'russian phonk',
  'russian drift',
  'russian pop',
  'русский рэп',
  'russian drill',
  'russia chart hits',
  'russian viral',
  'russian indie',
  'russian electronic',
  'shanson',
  'CIS rap',
] as const

/** Международные запросы (~30% выборки) */
const HOME_QUERIES_INTL = [
  'billboard hot',
  'american chart pop',
  'hip hop usa',
  'trap atlanta',
  'latin pop',
  'uk drill',
  'pop mainstream',
  'rnb usa',
  'edm festival',
  'indie rock',
  'country usa',
  'reggaeton',
  'afrobeats',
  'house music',
  'lofi hip hop',
] as const

/** Доля русскоязычных / RU-фокус строк при сборе главной (треки, артисты, плейлисты). */
const HOME_RU_QUERY_RATIO = 0.7

/** На главной показываем только артистов с числом подписчиков строго больше этого порога. */
const MIN_HOME_ARTIST_FOLLOWERS = 30_000

/**
 * Первые в блоке «Исполнители» — @username SoundCloud (порядок сохраняется).
 * `handles` — варианты URL resolve (на SC часто og-buda, а не ogbuda).
 */
const HOME_PINNED_ARTISTS: { key: string, handles: string[] }[] = [
  { key: 'fortunasound', handles: ['fortunasound'] },
  { key: 'xanzlighter', handles: ['xanzlighter'] },
  { key: 'tuborosho', handles: ['tuborosho', 'tubo-rosho'] },
  { key: 'ogbuda', handles: ['ogbuda', 'og-buda', 'og_buda'] },
  { key: 'deaddynastyph', handles: ['deaddynastyph', 'dead-dynasty-ph', 'deaddynasty'] },
  { key: 'tewiq', handles: ['tewiq'] },
  { key: 'darkprinceee', handles: ['darkprinceee', 'dark-princeee'] },
]

const homePinnedArtists = useState<SoundcloudUserSummary[]>('soundflow-home-pinned-artists', () => [])

async function fetchPinnedHomeArtists(): Promise<SoundcloudUserSummary[]> {
  const usedIds = new Set<number>()
  const out: SoundcloudUserSummary[] = []

  for (const spec of HOME_PINNED_ARTISTS) {
    const u = await fetchSoundcloudUserByHandles(spec.key, spec.handles)
    if (u && !usedIds.has(u.id)) {
      usedIds.add(u.id)
      out.push(u)
    }
  }

  return out
}

function pickBalancedHomeQueries(total: number): string[] {
  const ru = shuffledCopy([...HOME_QUERIES_RU])
  const intl = shuffledCopy([...HOME_QUERIES_INTL])
  let ruNeed = Math.round(total * HOME_RU_QUERY_RATIO)
  let intlNeed = total - ruNeed
  if (ruNeed > ru.length) {
    intlNeed += ruNeed - ru.length
    ruNeed = ru.length
  }
  if (intlNeed > intl.length) {
    ruNeed = Math.min(ru.length, ruNeed + (intlNeed - intl.length))
    intlNeed = intl.length
  }
  const out: string[] = []
  for (let i = 0; i < ruNeed; i++)
    out.push(ru[i]!)
  for (let i = 0; i < intlNeed; i++)
    out.push(intl[i]!)
  return shuffledCopy(out)
}

function shuffledCopy<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** Каталог главной живёт в useState — не пропадает при смене маршрута в SPA */
const scTracks = useState<SoundcloudQueueTrack[]>('soundflow-home-sc-tracks', () => [])
const homeArtists = useState<SoundcloudUserSummary[]>('soundflow-home-artists', () => [])
const homePlaylists = useState<SoundcloudPlaylistSummary[]>('soundflow-home-playlists', () => [])
/** true только при первой загрузке пустого каталога */
const scLoading = ref(!scTracks.value.length)
const scPlayForced = ref(false)
const scAutoPlayNext = ref(false)

const scDeck = useSoundcloudDeck()
const playback = usePlaybackStore()
const { showInitialPlayerShell } = useSitePlayerShellLoading()
const { preferUploadPlayer, uploadTrackMeta, uploadPlayer } = useUserUploadPlayerIfActive()

/** Совпадения по строке поиска только в уже загруженном каталоге главной. */
const searchMatchTracks = computed(() => {
  const q = headerSearchQuery.value.trim().toLowerCase()
  if (!q)
    return []
  return scTracks.value.filter(t =>
    `${t.title} ${t.artist}`.toLowerCase().includes(q),
  )
})

/** Локальные совпадения + выдача API (без дубликатов по id). */
const combinedSearchTracks = computed(() => {
  if (!headerSearchQuery.value.trim())
    return []
  const byId = new Map<number, SoundcloudQueueTrack>()
  for (const t of searchMatchTracks.value)
    byId.set(t.id, t)
  for (const t of apiSearchTracks.value) {
    if (!byId.has(t.id))
      byId.set(t.id, t)
  }
  return [...byId.values()]
})

/** Для кнопок вперёд/назад: при поиске — совпадения каталога + API, иначе весь каталог. */
const queueTracks = computed(() => {
  if (!headerSearchQuery.value.trim())
    return scTracks.value
  return combinedSearchTracks.value.length ? combinedSearchTracks.value : scTracks.value
})

const currentTrackId = ref(0)
const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)
const playbackFlow = usePlaybackFlowStore()

const EMPTY: SoundcloudQueueTrack = {
  id: 0,
  title: '',
  artist: '',
  album: '',
  time: '0:00',
  permalink_url: '',
  cover: '',
}

function resolveTrack(id: number): SoundcloudQueueTrack | null {
  if (!id)
    return null
  return scTracks.value.find(x => x.id === id)
    ?? apiSearchTracks.value.find(x => x.id === id)
    ?? null
}

const currentTrack = computed((): SoundcloudQueueTrack => {
  const id = currentTrackId.value
  if (id) {
    const t = resolveTrack(id)
    if (t)
      return t
  }
  return scTracks.value[0] ?? EMPTY
})

function withResolvedArtistId(t: SoundcloudQueueTrack): SoundcloudQueueTrack {
  const artistId = resolveArtistPageId(t, {
    fallbackTrack: playback.activeTrack,
    artistsByName: homeArtists.value,
  })
  if (!artistId || t.artistId === artistId)
    return t
  return { ...t, artistId }
}

/** Пока локальный `currentTrack` ещё без ссылки — в шапке плеера показываем стор (сессия после reload). */
const { addCurrentToQueue } = useSitePlayerQueueEvents(() => playerBarTrack.value)

const playerBarTrack = computed((): SoundcloudQueueTrack => {
  const c = currentTrack.value
  if (c.permalink_url)
    return withResolvedArtistId(c)
  const p = playback.activeTrack
  if (p.permalink_url)
    return withResolvedArtistId(p)
  return c
})

function homeCatalogMissingArtistIds(list: SoundcloudQueueTrack[]) {
  return list.some(t => t.id > 0 && t.permalink_url?.trim() && !t.artistId)
}

/** Если в сторе есть активный трек (в т.ч. из сессии после reload), держим его в каталоге — иначе выбор сбросится на первый трек из новой выдачи API */
function prependActiveTrackIfMissing(list: SoundcloudQueueTrack[]) {
  const at = playback.activeTrack
  if (!at.id || !at.permalink_url || list.some(t => t.id === at.id))
    return false
  scTracks.value = [at, ...list]
  return true
}

watch(scTracks, (list) => {
  if (!list.length) {
    if (!resolveTrack(currentTrackId.value))
      currentTrackId.value = 0
    return
  }
  /** Пока app.vue восстанавливает сессию в iframe — не трогаем дек (см. applyHomeTrackSelection). */
  if (!playback.deckSessionReady)
    return
  if (prependActiveTrackIfMissing(list))
    return
  /** Сначала сохраняем явный выбор (поиск и т.д.) — стор обновляется в watch(currentTrackId) позже и ещё может указывать на старый трек */
  const id = currentTrackId.value
  if (id && resolveTrack(id))
    return
  const saved = playback.activeTrack.id
  if (saved && list.some(t => t.id === saved)) {
    currentTrackId.value = saved
    return
  }
  currentTrackId.value = list[0]!.id
})

watch(currentTrackId, (id, prev) => {
  if (!id)
    return
  const raw = resolveTrack(id)
  if (!raw?.permalink_url)
    return
  const t = withResolvedArtistId(raw)
  playback.setActiveTrack(t)
  let autoplay = false
  if (scPlayForced.value) {
    scPlayForced.value = false
    autoplay = true
  }
  else if (scAutoPlayNext.value) {
    scAutoPlayNext.value = false
    autoplay = true
  }
  /** prev === 0 — первая привязка к треку после reload/каталога, не копируем «играет» с демо-iframe */
  else if (prev !== undefined && prev !== 0) {
    autoplay = scDeck.isPlaying.value
  }
  void (async () => {
    await playback.whenDeckSessionReady()
    await scDeck.loadTrack(t.permalink_url, {
      autoPlay: autoplay,
      durationMsHint: t.durationMs,
    })
  })().catch((e) => {
    console.error(e)
  })
})

watch(
  () => playback.deckSessionReady,
  (ready) => {
    if (ready && scTracks.value.length)
      reconcileHomeTrackSelection()
  },
)

function sliceSc(list: SoundcloudQueueTrack[], start: number, len: number) {
  if (!list.length)
    return []
  const n = list.length
  const out: SoundcloudQueueTrack[] = []
  for (let i = 0; i < len; i++)
    out.push(list[(start + i) % n]!)
  return out
}

function toRowItem(t: SoundcloudQueueTrack) {
  return { title: t.title, artist: t.artist, id: t.id, coverSrc: t.cover }
}

const activeTabIndex = ref(0)

/** Смещение слайсов по вкладке, чтобы блоки не повторяли один и тот же кусок */
const tabSliceBase = computed(() => activeTabIndex.value * 24)

const HOME_ROW_CARD_COUNT = 12
const HOME_ROW_INITIAL_VISIBLE = 5

const libraryRowItems = computed(() => sliceSc(scTracks.value, tabSliceBase.value + 0, HOME_ROW_CARD_COUNT).map(toRowItem))
const recentRowItems = computed(() => sliceSc(scTracks.value, tabSliceBase.value + 6, HOME_ROW_CARD_COUNT).map(toRowItem))
const genreRowItems = computed(() => sliceSc(scTracks.value, tabSliceBase.value + 12, HOME_ROW_CARD_COUNT).map(toRowItem))
const exploreRowItems = computed(() => sliceSc(scTracks.value, tabSliceBase.value + 18, HOME_ROW_CARD_COUNT).map(toRowItem))
const premiereTracks = computed(() => sliceSc(scTracks.value, tabSliceBase.value + 3, HOME_ROW_CARD_COUNT))

const styleChips = ['Дрифт-фонк', 'SoundCloud Rap', 'Lo-fi Rap', 'Trap / электро']
const activeStyleChipIndex = ref(0)

const styleCardsForChip = computed(() => {
  const list = scTracks.value
  if (!list.length)
    return [] as ReturnType<typeof toRowItem>[]
  const chip = activeStyleChipIndex.value
  const n = list.length
  return Array.from({ length: HOME_ROW_CARD_COUNT }, (_, i) => {
    const t = list[(chip * 4 + i) % n]!
    return toRowItem(t)
  })
})

const styleCardsExpanded = ref(false)
const artistsExpanded = ref(false)
const playlistsExpanded = ref(false)

const visibleStyleCards = computed(() => {
  const all = styleCardsForChip.value
  if (styleCardsExpanded.value || all.length <= HOME_ROW_INITIAL_VISIBLE)
    return all
  return all.slice(0, HOME_ROW_INITIAL_VISIBLE)
})

const visibleHomeArtists = computed(() => {
  const pinned = homePinnedArtists.value
  const pinnedIds = new Set(pinned.map(u => u.id))
  const rest = homeArtists.value.filter(u => !pinnedIds.has(u.id))
  if (artistsExpanded.value)
    return [...pinned, ...rest]
  // Свёрнуто: только закреплённые, без подмешивания случайных из поиска
  if (pinned.length > 0)
    return pinned
  return rest.slice(0, HOME_ROW_INITIAL_VISIBLE)
})

const visibleHomePlaylists = computed(() => {
  const all = homePlaylists.value
  if (playlistsExpanded.value || all.length <= HOME_ROW_INITIAL_VISIBLE)
    return all
  return all.slice(0, HOME_ROW_INITIAL_VISIBLE)
})

watch(activeStyleChipIndex, () => {
  styleCardsExpanded.value = false
})

function homeCardsRowClass(expanded: boolean) {
  return expanded
    ? 'home-cards-row home-cards-row--grid no-scrollbar'
    : 'home-cards-row home-cards-row--scroll no-scrollbar'
}


async function loadHomeArtists() {
  try {
    const [pinned, ...searchBatches] = await Promise.all([
      fetchPinnedHomeArtists(),
      ...pickBalancedHomeQueries(12).map(q => fetchSoundcloudUsers(q, 15)),
    ])
    homePinnedArtists.value = pinned
    const pinnedIds = new Set(pinned.map(u => u.id))
    const withTracks = new Map<number, SoundcloudUserSummary>()
    const withoutTracks = new Map<number, SoundcloudUserSummary>()
    for (const batch of searchBatches) {
      for (const u of batch) {
        if (pinnedIds.has(u.id))
          continue
        if (u.followers <= MIN_HOME_ARTIST_FOLLOWERS)
          continue
        if (withTracks.has(u.id) || withoutTracks.has(u.id))
          continue
        if (u.trackCount > 0)
          withTracks.set(u.id, u)
        else
          withoutTracks.set(u.id, u)
      }
    }
    let list = shuffledCopy([...withTracks.values()])
    if (list.length < 10) {
      const rest = shuffledCopy([...withoutTracks.values()])
      for (const u of rest) {
        if (list.length >= 16)
          break
        list.push(u)
      }
    }
    const restSlots = Math.max(0, 16 - pinned.length)
    homeArtists.value = [...pinned, ...list.slice(0, restSlots)]
  }
  catch (e) {
    console.error(e)
    homeArtists.value = []
  }
}

async function loadHomePlaylists() {
  try {
    const queries = pickBalancedHomeQueries(6)
    const batches = await Promise.all(
      queries.map(q => fetchSoundcloudPlaylists(q, 8)),
    )
    const byId = new Map<number, SoundcloudPlaylistSummary>()
    for (const batch of batches) {
      for (const pl of batch) {
        if (!byId.has(pl.id))
          byId.set(pl.id, pl)
      }
    }
    homePlaylists.value = shuffledCopy([...byId.values()]).slice(0, 14)
  }
  catch (e) {
    console.error(e)
    homePlaylists.value = []
  }
}

async function loadHomeCatalog() {
  scLoading.value = true
  try {
    const queries = pickBalancedHomeQueries(9)
    const batches = await Promise.race([
      Promise.all(queries.map(q => fetchSoundcloudTracks(q, 12))),
      new Promise<SoundcloudQueueTrack[][]>((_, reject) => {
        setTimeout(() => reject(new Error('Таймаут загрузки каталога главной')), 25_000)
      }),
    ])
    const byId = new Map<number, SoundcloudQueueTrack>()
    for (const batch of batches) {
      for (const t of batch)
        byId.set(t.id, t)
    }
    const at = playback.activeTrack
    if (at.id && at.permalink_url && !byId.has(at.id))
      byId.set(at.id, at)
    scTracks.value = shuffledCopy([...byId.values()])
  }
  catch (e) {
    scTracks.value = []
    console.error(e)
  }
  finally {
    scLoading.value = false
  }
}

function reconcileHomeTrackSelection() {
  if (!scTracks.value.length) {
    currentTrackId.value = 0
    return
  }
  prependActiveTrackIfMissing(scTracks.value)
  const prefer = playback.activeTrack.id
  if (prefer && scTracks.value.some(t => t.id === prefer))
    currentTrackId.value = prefer
  else if (playback.activeTrack.id && playback.activeTrack.permalink_url)
    currentTrackId.value = playback.activeTrack.id
  else if (!currentTrackId.value || !resolveTrack(currentTrackId.value))
    currentTrackId.value = scTracks.value[0]?.id ?? 0
}

/** После восстановления SoundCloud-дека — не грузим трек в iframe до готовности. */
async function applyHomeTrackSelection() {
  await playback.whenDeckSessionReady()
  reconcileHomeTrackSelection()
}

function isFullPageReload() {
  if (!import.meta.client)
    return false
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  return nav?.type === 'reload'
}

onMounted(async () => {
  playbackFlow.setOnSoundcloudTrackEnded(handleSoundcloudNaturalEnd)

  if (isFullPageReload()) {
    scTracks.value = []
    homeArtists.value = []
    homePlaylists.value = []
    scLoading.value = true
    currentTrackId.value = 0
  }

  const promises: Promise<unknown>[] = []
  if (!homeArtists.value.length)
    promises.push(loadHomeArtists())
  if (!homePlaylists.value.length)
    promises.push(loadHomePlaylists())
  if (scTracks.value.length) {
    if (homeCatalogMissingArtistIds(scTracks.value))
      promises.push(loadHomeCatalog().then(() => applyHomeTrackSelection()))
    else {
      scLoading.value = false
      promises.push(applyHomeTrackSelection())
    }
  }
  else {
    promises.push(loadHomeCatalog().then(() => applyHomeTrackSelection()))
  }
  if (promises.length)
    await Promise.all(promises)
})

onUnmounted(() => {
  playbackFlow.setOnSoundcloudTrackEnded(null)
})

function playScFromList(id: number) {
  if (!scTracks.value.some(t => t.id === id)) {
    const t = resolveTrack(id)
    if (t)
      scTracks.value = [...scTracks.value, t]
  }
  /* Тот же трек уже в деке: watch не сработает — с паузы возобновляем явно */
  if (currentTrackId.value === id) {
    if (!scDeck.isPlaying.value) {
      void scDeck.ensureWidget()
        .then(() => scDeck.play())
        .catch((e) => {
          console.error(e)
        })
    }
    return
  }
  scPlayForced.value = true
  currentTrackId.value = id
}

async function pauseScPlayback() {
  try {
    await scDeck.ensureWidget()
    await scDeck.pause()
  }
  catch (e) {
    console.error(e)
  }
}

const { playTrack } = usePlaySoundcloudTrack({
  listTracks: queueTracks,
  currentTrackId,
  scPlayForced,
  scAutoPlayNext,
})

const { playQueuedTrack } = usePlayQueuedTrack({ currentTrackId, listTracks: queueTracks })

const { skipNext, skipPrev, advanceOnNaturalEnd } = useQueueNavigation(
  queueTracks,
  currentTrackId,
  shuffleEnabled,
  playQueuedTrack,
)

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
  const list = queueTracks.value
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

/** undefined — нет выпадающего поиска (загрузка); иначе список для шапки (каталог + API при запросе ≥2 символов). */
const headerSearchHits = computed(() => {
  if (scLoading.value || !scTracks.value.length)
    return undefined
  const q = headerSearchQuery.value.trim()
  const seen = new Set<number>()
  const out: { id: number, title: string, artist: string, cover: string }[] = []
  for (const t of searchMatchTracks.value) {
    seen.add(t.id)
    out.push({ id: t.id, title: t.title, artist: t.artist, cover: t.cover })
  }
  if (q.length >= 2) {
    for (const t of apiSearchTracks.value) {
      if (seen.has(t.id))
        continue
      seen.add(t.id)
      out.push({ id: t.id, title: t.title, artist: t.artist, cover: t.cover })
      if (out.length >= 30)
        break
    }
  }
  return out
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
  artistsByName: homeArtists,
})

async function togglePlayback() {
  if (preferUploadPlayer.value && uploadPlayer) {
    await uploadPlayer.toggleUploadPlayback()
    return
  }
  if (!playerBarTrack.value?.id)
    return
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

function toggleShuffle() {
  transport.toggleShuffle()
}

function cycleRepeat() {
  transport.cycleRepeat()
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
          @select-search-hit="playScFromList"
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
          <HomeFeedSkeleton v-if="scLoading && !scTracks.length" />
          <template v-else>
          <div class="mb-7 flex flex-wrap items-center gap-5 sm:gap-12" role="tablist" aria-label="Разделы главной">
            <button
              v-for="(tab, index) in tabs"
              :key="tab"
              type="button"
              role="tab"
              class="tab-button"
              :class="{ 'is-active': activeTabIndex === index }"
              :aria-selected="activeTabIndex === index"
              @click="activeTabIndex = index"
            >
              {{ tab }}
            </button>
          </div>

          <div v-show="activeTabIndex === 0" class="space-y-9">
            <SectionRow
              :title="forYouSectionTitle"
              :items="libraryRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <SectionRow
              title="Недавно прослушано"
              :items="recentRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <section aria-labelledby="style-heading-for-you">
              <div class="mb-5 flex items-center justify-between gap-6">
                <h2 id="style-heading-for-you" class="text-xl font-semibold sm:text-2xl">
                  В стиле
                </h2>
                <button
                  v-if="styleCardsForChip.length > HOME_ROW_INITIAL_VISIBLE"
                  type="button"
                  class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
                  @click="styleCardsExpanded = !styleCardsExpanded"
                >
                  {{ styleCardsExpanded ? 'Скрыть' : 'Показать все' }}
                </button>
              </div>
              <div class="mb-6 flex gap-12 overflow-x-auto pb-1" role="tablist" aria-label="Стили">
                <button
                  v-for="(label, index) in styleChips"
                  :key="`style-chip-you-${index}`"
                  type="button"
                  role="tab"
                  class="style-chip"
                  :class="{ 'is-active': activeStyleChipIndex === index }"
                  :aria-selected="activeStyleChipIndex === index"
                  @click="activeStyleChipIndex = index"
                >
                  {{ label }}
                </button>
              </div>
              <div :class="homeCardsRowClass(styleCardsExpanded)">
                <MusicCard
                  v-for="(item, index) in visibleStyleCards"
                  :key="`style-card-you-${activeStyleChipIndex}-${index}`"
                  :artist="item.artist"
                  :title="item.title"
                  :cover-src="item.coverSrc"
                  :track-id="item.id"
                  :active-track-id="currentTrackId"
                  :deck-playing="scIsPlaying"
                  @play="playScFromList"
                  @pause="pauseScPlayback"
                />
              </div>
            </section>

            <section class="grid gap-6 md:grid-cols-[1fr_1fr] xl:grid-cols-[1fr_1fr_1fr]">
              <div class="md:col-span-2 xl:col-span-3">
                <div class="mb-5 flex items-center gap-5">
                  <img class="h-16 w-16 rounded-xl object-cover shadow-lg shadow-purple-950/20" src="/img/premier.png" alt="">
                  <div>
                    <h2 class="text-xl font-semibold sm:text-2xl">Премьера</h2>
                    <p class="text-base text-white/75">Новинки по вашему вкусу</p>
                  </div>
                </div>
              </div>

              <div
                v-for="(track, index) in premiereTracks"
                :key="`release-${track.id}-${index}`"
                role="button"
                tabindex="0"
                class="flex min-w-0 cursor-pointer items-center gap-4 rounded-xl p-1 transition hover:bg-white/5"
                @click="playScFromList(track.id)"
                @keydown.enter.prevent="playScFromList(track.id)"
              >
                <TrackArtwork
                  :src="track.cover"
                  alt=""
                  class="h-14 w-14 shrink-0 rounded-lg ring-1 ring-inset ring-white/25"
                />
                <div class="min-w-0 flex-1">
                  <h3 class="truncate text-base font-semibold sm:text-lg">{{ track.title }}</h3>
                  <p class="truncate text-sm text-white/75 sm:text-base">{{ track.artist }}</p>
                </div>
                <span class="shrink-0 text-sm text-white/70">{{ track.time }}</span>
              </div>
            </section>

            <section v-if="homePlaylists.length" aria-labelledby="home-playlists-heading">
              <div class="mb-6 flex items-center justify-between gap-6">
                <h2 id="home-playlists-heading" class="text-xl font-semibold sm:text-2xl">
                  Плейлисты
                </h2>
                <button
                  v-if="homePlaylists.length > HOME_ROW_INITIAL_VISIBLE"
                  type="button"
                  class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
                  @click="playlistsExpanded = !playlistsExpanded"
                >
                  {{ playlistsExpanded ? 'Скрыть' : 'Показать все' }}
                </button>
              </div>
              <div :class="homeCardsRowClass(playlistsExpanded)">
                <NuxtLink
                  v-for="(pl, index) in visibleHomePlaylists"
                  :key="`pl-${pl.id}-${index}`"
                  :to="`/playlist/${pl.id}`"
                  class="home-playlist-slot group flex shrink-0 flex-col gap-2 rounded-2xl p-2 text-left no-underline text-inherit transition hover:bg-white/6"
                >
                  <TrackArtwork
                    :src="pl.cover"
                    alt=""
                    class="aspect-square w-full rounded-xl object-cover ring-1 ring-inset ring-white/15 shadow-lg shadow-black/30"
                  />
                  <p class="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-white">
                    {{ pl.title }}
                  </p>
                  <p class="truncate text-xs text-white/65">
                    {{ pl.curator }} · {{ pl.trackCount }} треков
                  </p>
                </NuxtLink>
              </div>
            </section>

            <SectionRow
              title="По жанрам"
              :items="genreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />

            <section>
              <div class="mb-6 flex items-center justify-between gap-6">
                <h2 class="text-xl font-semibold sm:text-2xl">Артисты</h2>
                <button
                  v-if="homeArtists.length > HOME_ROW_INITIAL_VISIBLE"
                  type="button"
                  class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
                  @click="artistsExpanded = !artistsExpanded"
                >
                  {{ artistsExpanded ? 'Скрыть' : 'Показать все' }}
                </button>
              </div>

              <div :class="homeCardsRowClass(artistsExpanded)">
                <article
                  v-for="(u, index) in visibleHomeArtists"
                  :key="`artist-${u.id}-${index}`"
                  role="link"
                  tabindex="0"
                  class="home-artist-slot relative cursor-pointer pt-2 transition hover:opacity-95"
                  @click="navigateTo(`/artist/${u.id}`)"
                  @keydown.enter.prevent="navigateTo(`/artist/${u.id}`)"
                >
                  <TrackArtwork
                    :src="u.avatarUrl"
                    alt=""
                    class="mx-auto h-40 w-40 rounded-full object-cover ring-1 ring-inset ring-white/20"
                  />
                  <div class="glass-pill -mt-8 flex h-14 flex-col items-center justify-center rounded-xl px-5 text-center">
                    <h3 class="line-clamp-2 text-sm font-semibold">{{ u.fullName }}</h3>
                    <p class="truncate text-xs text-white/80">@{{ u.username }}</p>
                  </div>
                </article>
              </div>
            </section>

            <SectionRow
              title="Исследуйте новый для себя жанр"
              :items="exploreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
          </div>

          <div v-show="activeTabIndex === 1" class="space-y-9">
            <SectionRow
              title="Новинки недели"
              :items="libraryRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <SectionRow
              title="Свежие альбомы"
              :items="recentRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <section class="grid gap-6 md:grid-cols-[1fr_1fr] xl:grid-cols-[1fr_1fr_1fr]">
              <div class="md:col-span-2 xl:col-span-3">
                <div class="mb-5 flex items-center gap-5">
                  <img class="h-16 w-16 rounded-xl object-cover shadow-lg shadow-purple-950/20" src="/img/premier.png" alt="">
                  <div>
                    <h2 class="text-xl font-semibold sm:text-2xl">Свежая премьера</h2>
                    <p class="text-base text-white/75">То, что вышло на этой неделе</p>
                  </div>
                </div>
              </div>
              <div
                v-for="(track, index) in premiereTracks"
                :key="`new-release-${track.id}-${index}`"
                role="button"
                tabindex="0"
                class="flex min-w-0 cursor-pointer items-center gap-4 rounded-xl p-1 transition hover:bg-white/5"
                @click="playScFromList(track.id)"
                @keydown.enter.prevent="playScFromList(track.id)"
              >
                <TrackArtwork
                  :src="track.cover"
                  alt=""
                  class="h-14 w-14 shrink-0 rounded-lg ring-1 ring-inset ring-white/25"
                />
                <div class="min-w-0 flex-1">
                  <h3 class="truncate text-base font-semibold sm:text-lg">{{ track.title }}</h3>
                  <p class="truncate text-sm text-white/75 sm:text-base">{{ track.artist }}</p>
                </div>
                <span class="shrink-0 text-sm text-white/70">{{ track.time }}</span>
              </div>
            </section>
            <SectionRow
              title="Новинки в жанрах"
              :items="genreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <SectionRow
              title="Попробуйте новое"
              :items="exploreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
          </div>

          <div v-show="activeTabIndex === 2" class="space-y-9">
            <SectionRow
              title="Чарт SoundFlow"
              :items="libraryRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <SectionRow
              title="Вирусное сегодня"
              :items="recentRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <section aria-labelledby="style-heading-trends">
              <div class="mb-5 flex items-center justify-between gap-6">
                <h2 id="style-heading-trends" class="text-xl font-semibold sm:text-2xl">
                  Тренды стиля
                </h2>
                <button
                  v-if="styleCardsForChip.length > HOME_ROW_INITIAL_VISIBLE"
                  type="button"
                  class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
                  @click="styleCardsExpanded = !styleCardsExpanded"
                >
                  {{ styleCardsExpanded ? 'Скрыть' : 'Показать все' }}
                </button>
              </div>
              <div class="mb-6 flex gap-12 overflow-x-auto pb-1" role="tablist" aria-label="Тренды по стилю">
                <button
                  v-for="(label, index) in styleChips"
                  :key="`trend-chip-${index}`"
                  type="button"
                  role="tab"
                  class="style-chip"
                  :class="{ 'is-active': activeStyleChipIndex === index }"
                  :aria-selected="activeStyleChipIndex === index"
                  @click="activeStyleChipIndex = index"
                >
                  {{ label }}
                </button>
              </div>
              <div :class="homeCardsRowClass(styleCardsExpanded)">
                <MusicCard
                  v-for="(item, index) in visibleStyleCards"
                  :key="`trend-card-${activeStyleChipIndex}-${index}`"
                  :artist="item.artist"
                  :title="item.title"
                  :cover-src="item.coverSrc"
                  :track-id="item.id"
                  :active-track-id="currentTrackId"
                  :deck-playing="scIsPlaying"
                  @play="playScFromList"
                  @pause="pauseScPlayback"
                />
              </div>
            </section>
            <SectionRow
              title="Горячие жанры"
              :items="genreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
            <section>
              <div class="mb-6 flex items-center justify-between gap-6">
                <h2 class="text-xl font-semibold sm:text-2xl">Артисты в тренде</h2>
                <button
                  v-if="homeArtists.length > HOME_ROW_INITIAL_VISIBLE"
                  type="button"
                  class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
                  @click="artistsExpanded = !artistsExpanded"
                >
                  {{ artistsExpanded ? 'Скрыть' : 'Показать все' }}
                </button>
              </div>
              <div :class="homeCardsRowClass(artistsExpanded)">
                <article
                  v-for="(u, index) in visibleHomeArtists"
                  :key="`trend-artist-${u.id}-${index}`"
                  role="link"
                  tabindex="0"
                  class="home-artist-slot relative cursor-pointer pt-2 transition hover:opacity-95"
                  @click="navigateTo(`/artist/${u.id}`)"
                  @keydown.enter.prevent="navigateTo(`/artist/${u.id}`)"
                >
                  <TrackArtwork
                    :src="u.avatarUrl"
                    alt=""
                    class="mx-auto h-40 w-40 rounded-full object-cover ring-1 ring-inset ring-white/20"
                  />
                  <div class="glass-pill -mt-8 flex h-14 flex-col items-center justify-center rounded-xl px-5 text-center">
                    <h3 class="line-clamp-2 text-sm font-semibold">{{ u.fullName }}</h3>
                    <p class="truncate text-xs text-white/80">@{{ u.username }}</p>
                  </div>
                </article>
              </div>
            </section>
            <SectionRow
              title="Исследуйте трендовые жанры"
              :items="exploreRowItems"
              :active-track-id="currentTrackId"
              :deck-playing="scIsPlaying"
              @play="playScFromList"
              @pause="pauseScPlayback"
            />
          </div>
          </template>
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
  </main>
</template>
