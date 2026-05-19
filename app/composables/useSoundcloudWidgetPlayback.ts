let apiPromise: Promise<void> | null = null

function loadWidgetApi(): Promise<void> {
  if (!import.meta.client)
    return Promise.resolve()
  if (window.SC?.Widget)
    return Promise.resolve()
  if (apiPromise)
    return apiPromise
  apiPromise = Promise.race([
    new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://w.soundcloud.com/player/api.js'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('Не загрузился player/api.js SoundCloud'))
      document.body.appendChild(s)
    }),
    new Promise<void>((_, reject) => {
      setTimeout(() => reject(new Error('Таймаут загрузки player/api.js SoundCloud')), 12_000)
    }),
  ]).catch((err) => {
    apiPromise = null
    throw err
  })
  return apiPromise
}

function formatMmSs(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r.toString().padStart(2, '0')}`
}

export type SoundcloudQueueTrack = {
  id: number
  title: string
  artist: string
  /** SoundCloud user id — для ссылки `/artist/:id` */
  artistId?: number
  album: string
  time: string
  permalink_url: string
  cover: string
  /** Длительность трека в мс (из API) — подсказка UI до ответа виджета */
  durationMs?: number
  playbackCount?: number
  /** Жанр / теги трека (SoundCloud `genre`, `tag_list`) */
  genre?: string
  /** Доп. теги из `tag_list` для чипов на странице артиста */
  tags?: string[]
}

/** Расширенные поля для страницы трека */
export type SoundcloudTrackPageDetail = SoundcloudQueueTrack & {
  coverHero: string
  playbackCount: number
  createdAt: string
  genre: string
}

/** Карточка артиста / пользователь SoundCloud */
export type SoundcloudUserSummary = {
  id: number
  username: string
  fullName: string
  city: string
  avatarUrl: string
  avatarHero: string
  followers: number
  trackCount: number
}

export type SoundcloudUserPageDetail = SoundcloudUserSummary & {
  description: string
}

/** Плейлист SoundCloud (карточка / страница) */
export type SoundcloudPlaylistSummary = {
  id: number
  title: string
  curator: string
  cover: string
  trackCount: number
  permalink_url: string
  description?: string
}

export function artistPageIdFromTrack(
  t: Pick<SoundcloudQueueTrack, 'artistId'> | null | undefined,
): number | undefined {
  const id = t?.artistId
  return typeof id === 'number' && Number.isFinite(id) && id > 0 ? id : undefined
}

/** SoundCloud user id из объекта `user`, `user_id` или urn `soundcloud:users:…`. */
export function soundcloudUserIdFromRaw(
  user: unknown,
  raw?: Record<string, unknown>,
): number | undefined {
  if (user && typeof user === 'object') {
    const o = user as Record<string, unknown>
    const idRaw = o.id
    const id = typeof idRaw === 'number' ? idRaw : Number(idRaw)
    if (Number.isFinite(id) && id > 0)
      return id
    const urn = typeof o.urn === 'string' ? o.urn : ''
    const fromUrn = urn.match(/soundcloud:users:(\d+)/i)
    if (fromUrn)
      return Number(fromUrn[1])
  }
  if (raw) {
    const uidRaw = raw.user_id
    const uid = typeof uidRaw === 'number' ? uidRaw : Number(uidRaw)
    if (Number.isFinite(uid) && uid > 0)
      return uid
  }
  return undefined
}

export type ArtistNameLookup = Pick<SoundcloudUserSummary, 'id' | 'username' | 'fullName'>

/** id артиста для `/artist/:id`: поле трека, активный трек в сторе или совпадение по имени. */
export function resolveArtistPageId(
  track: Pick<SoundcloudQueueTrack, 'artistId' | 'artist' | 'id'> | null | undefined,
  options?: {
    fallbackTrack?: Pick<SoundcloudQueueTrack, 'artistId' | 'id'> | null
    artistsByName?: ArtistNameLookup[] | null
  },
): number | undefined {
  const direct = artistPageIdFromTrack(track)
  if (direct)
    return direct
  const t = track
  if (!t?.id)
    return undefined
  const fb = options?.fallbackTrack
  if (fb && fb.id === t.id) {
    const fromStore = artistPageIdFromTrack(fb)
    if (fromStore)
      return fromStore
  }
  const name = t.artist?.trim().toLowerCase()
  const list = options?.artistsByName
  if (!name || !list?.length)
    return undefined
  const hit = list.find((u) => {
    if (u.id <= 0)
      return false
    const user = u.username.trim().toLowerCase()
    const full = u.fullName?.trim().toLowerCase() ?? ''
    return user === name || (full.length > 0 && full === name)
  })
  return hit?.id
}

export function useSoundcloudWidgetPlayback(iframeRef: Ref<HTMLIFrameElement | null>) {
  let api: SoundcloudWidgetApi | null = null
  let volumeWatchBound = false
  /** После load/seek виджет иногда шлёт ложный PLAY — подавляем, чтобы UI не показывал «паузу» при фактической паузе. */
  let suppressPlayUntil = 0

  function armPauseStabilize(ms: number) {
    if (ms > 0)
      suppressPlayUntil = Math.max(suppressPlayUntil, Date.now() + ms)
  }
  /** Канонический URL последнего `api.load` — чтобы не дергать load при повторном монтировании страницы с тем же треком */
  let loadedPermalinkKey = ''
  const playerVol = usePlayerVolume()

  function permalinkKey(url: string): string {
    const s = url.trim()
    if (!s)
      return ''
    try {
      const u = new URL(/^https?:/i.test(s) ? s : `https://${s}`)
      const host = u.hostname.replace(/^www\./, '')
      const path = u.pathname.replace(/\/+$/, '') || '/'
      return `${host}${path}`.toLowerCase()
    }
    catch {
      return s.toLowerCase()
    }
  }

  function applyWidgetVolume() {
    if (!api)
      return
    const v = playerVol.volume.value
    api.setVolume(Math.round(Math.min(1, Math.max(0, v)) * 100))
  }

  const ready = ref(false)
  const isPlaying = ref(false)
  const positionMs = ref(0)
  const durationMs = ref(0)
  const lastError = ref<string | null>(null)

  function applyPlayProgressArg(data: unknown) {
    if (data == null)
      return
    if (typeof data === 'number') {
      const d = durationMs.value
      if (d > 0 && data >= 0 && data <= 1)
        positionMs.value = Math.round(data * d)
      else if (data > 500)
        positionMs.value = Math.round(data)
      return
    }
    if (typeof data !== 'object')
      return
    const o = data as Record<string, unknown>
    const cur = o.currentPosition ?? o.current_position
    const dur = o.duration ?? o.duration_ms
    const rel = o.relativePosition ?? o.relative_position
    if (typeof cur === 'number' && cur >= 0)
      positionMs.value = cur
    if (typeof dur === 'number' && dur > 0)
      durationMs.value = dur
    if (typeof rel === 'number' && rel >= 0 && rel <= 1 && durationMs.value > 0)
      positionMs.value = Math.round(rel * durationMs.value)
  }

  function syncDurationFromWidget() {
    if (!api)
      return
    api.getDuration((dur: number) => {
      if (typeof dur === 'number' && dur > 0)
        durationMs.value = dur
    })
  }

  function syncPositionFromWidget() {
    if (!api)
      return
    api.getPosition((pos: number) => {
      if (typeof pos === 'number' && pos >= 0)
        positionMs.value = pos
    })
  }

  const timeLabel = computed(() => {
    const d = durationMs.value || 0
    const p = positionMs.value || 0
    if (!d)
      return '0:00'
    return `${formatMmSs(p)} / ${formatMmSs(d)}`
  })

  async function ensureWidget() {
    lastError.value = null
    const el = iframeRef.value
    if (!el)
      throw new Error('iframe плеера не найден')
    if (api)
      return
    await loadWidgetApi()
    if (!window.SC?.Widget)
      throw new Error('SC.Widget недоступен')
    const factory = window.SC.Widget as SoundcloudWidgetFactory
    api = factory(el)
    const Ev = factory.Events

    api.bind(Ev.READY, () => {
      ready.value = true
      syncDurationFromWidget()
      applyWidgetVolume()
    })
    /** После Cmd+R Safari iframe уже мог отдать READY до bind — иначе waitDeckReady ждёт вечно. */
    api.getDuration((dur: number) => {
      if (typeof dur === 'number' && dur > 0)
        ready.value = true
    })
    api.bind(Ev.PLAY, () => {
      if (Date.now() < suppressPlayUntil) {
        api.pause()
        isPlaying.value = false
        return
      }
      isPlaying.value = true
      if (import.meta.client)
        usePlaybackFlowStore().setLastAudioEngine('sc')
      syncDurationFromWidget()
      applyWidgetVolume()
    })
    api.bind(Ev.PAUSE, () => {
      isPlaying.value = false
    })
    api.bind(Ev.FINISH, () => {
      isPlaying.value = false
      positionMs.value = 0
      if (import.meta.client)
        queueMicrotask(() => usePlaybackFlowStore().emitSoundcloudTrackFinished())
    })
    api.bind(Ev.PLAY_PROGRESS, (payload: unknown) => {
      applyPlayProgressArg(payload)
    })
    api.bind(Ev.SEEK, (payload: unknown) => {
      applyPlayProgressArg(payload)
      syncPositionFromWidget()
    })

    if (!volumeWatchBound) {
      volumeWatchBound = true
      watch(playerVol.volume, applyWidgetVolume, { immediate: true })
    }
  }

  watch(iframeRef, () => {
    if (iframeRef.value && !api)
      void ensureWidget().catch((e) => {
        lastError.value = e instanceof Error ? e.message : String(e)
      })
  }, { immediate: true })

  async function loadTrack(
    permalinkUrl: string,
    opts?: {
      autoPlay?: boolean
      durationMsHint?: number
      forceReload?: boolean
      /** После загрузки — перемотка (например восстановление сессии). */
      resumePositionMs?: number
      /**
       * мс — игнорировать события PLAY от виджета (повторно pause), чтобы совпасть с паузой после reload.
       * Задаётся при восстановлении сессии из app.vue.
       */
      suppressSpuriousPlayMs?: number
    },
  ) {
    await ensureWidget()
    if (!api)
      return
    const key = permalinkKey(permalinkUrl)
    const sameLoaded = key !== '' && key === loadedPermalinkKey

    if (opts?.durationMsHint)
      durationMs.value = opts.durationMsHint

    const resumeRaw = opts?.resumePositionMs
    const resume = typeof resumeRaw === 'number' && resumeRaw > 0 ? resumeRaw : undefined

    const stabilizeMs = opts?.suppressSpuriousPlayMs ?? 0

    function maybeArmStabilize() {
      if (stabilizeMs > 0)
        armPauseStabilize(stabilizeMs)
    }

    function applyResumeThenPlay() {
      if (!api)
        return
      const d = durationMs.value || opts?.durationMsHint || 0
      if (resume !== undefined) {
        if (d > 0) {
          const clamped = Math.min(resume, Math.max(0, d - 300))
          api.seekTo(Math.round(clamped))
          positionMs.value = Math.round(clamped)
        }
        else {
          api.seekTo(Math.round(resume))
          positionMs.value = Math.round(resume)
        }
        applyWidgetVolume()
        if (opts?.autoPlay)
          api.play()
        else {
          api.pause()
          isPlaying.value = false
          maybeArmStabilize()
        }
        return
      }
      applyWidgetVolume()
    }

    if (sameLoaded && !opts?.forceReload) {
      applyWidgetVolume()
      if (resume !== undefined) {
        maybeArmStabilize()
        requestAnimationFrame(() => {
          syncDurationFromWidget()
          applyResumeThenPlay()
        })
      }
      else if (opts?.autoPlay) {
        api.play()
      }
      return
    }

    const useAutoPlayInLoad = resume === undefined ? (opts?.autoPlay ?? false) : false

    api.load(permalinkUrl, {
      auto_play: useAutoPlayInLoad,
      visual: false,
      callback: () => {
        loadedPermalinkKey = key
        maybeArmStabilize()
        syncDurationFromWidget()
        applyWidgetVolume()
        requestAnimationFrame(() => {
          applyWidgetVolume()
          applyResumeThenPlay()
          if (resume !== undefined && !opts?.autoPlay)
            maybeArmStabilize()
        })
      },
    })
  }

  async function toggle() {
    if (!api)
      return
    api.toggle()
  }

  async function play() {
    if (!api)
      return
    api.play()
  }

  async function pause() {
    if (!api)
      return
    api.pause()
  }

  async function seekTo(ms: number) {
    await ensureWidget()
    if (!api)
      return
    const t = Math.max(0, Math.round(ms))
    api.seekTo(t)
  }

  return {
    ready,
    isPlaying,
    positionMs,
    durationMs,
    timeLabel,
    lastError,
    ensureWidget,
    loadTrack,
    toggle,
    play,
    pause,
    seekTo,
  }
}

function scArtworkUrl(raw: string, size: 't200x200' | 't500x500') {
  const u = raw.trim()
  if (!u)
    return ''
  return u.replace('-large', `-${size}`).replace('-t500x500', `-${size}`)
}

export function normalizeSoundcloudUser(raw: Record<string, unknown>): SoundcloudUserSummary | null {
  const id = typeof raw.id === 'number' ? raw.id : Number(raw.id)
  if (!Number.isFinite(id) || id <= 0)
    return null
  const username = typeof raw.username === 'string' ? raw.username.trim() : ''
  if (!username)
    return null
  const fullName = typeof raw.full_name === 'string' ? raw.full_name.trim() : ''
  const city = typeof raw.city === 'string' ? raw.city.trim() : ''
  const avatar = typeof raw.avatar_url === 'string' ? raw.avatar_url.trim() : ''
  const followers = typeof raw.followers_count === 'number' ? raw.followers_count : 0
  const trackCount = typeof raw.track_count === 'number' ? raw.track_count : 0
  const avatarUrl = avatar ? scArtworkUrl(avatar, 't200x200') : ''
  const avatarHero = avatar ? scArtworkUrl(avatar, 't500x500') : ''
  return {
    id,
    username,
    fullName: fullName || username,
    city,
    avatarUrl,
    avatarHero,
    followers,
    trackCount,
  }
}

export function normalizeSoundcloudUserDetail(raw: Record<string, unknown>): SoundcloudUserPageDetail | null {
  const base = normalizeSoundcloudUser(raw)
  if (!base)
    return null
  const description = typeof raw.description === 'string' ? raw.description.trim() : ''
  return { ...base, description }
}

export function normalizeSoundcloudPlaylist(raw: Record<string, unknown>): SoundcloudPlaylistSummary | null {
  const id = typeof raw.id === 'number' ? raw.id : Number(raw.id)
  if (!Number.isFinite(id) || id <= 0)
    return null
  const permalink_url = typeof raw.permalink_url === 'string' ? raw.permalink_url.trim() : ''
  if (!permalink_url)
    return null
  const title = typeof raw.title === 'string' ? raw.title.trim() || '—' : '—'
  const user = raw.user as Record<string, unknown> | undefined
  const curator
    = typeof user?.username === 'string' ? user.username.trim()
      : typeof user?.permalink === 'string' ? user.permalink.trim()
      : '—'
  const artwork = typeof raw.artwork_url === 'string' ? raw.artwork_url.trim() : ''
  const cover = artwork ? scArtworkUrl(artwork, 't200x200') : ''
  const trackCount = typeof raw.track_count === 'number' ? raw.track_count : 0
  const description = typeof raw.description === 'string' ? raw.description.trim() : ''
  return {
    id,
    title,
    curator,
    cover,
    trackCount,
    permalink_url,
    description: description || undefined,
  }
}

function extractPlaylistTracksFromRaw(raw: Record<string, unknown>): Record<string, unknown>[] {
  const tr = raw.tracks
  if (!tr)
    return []
  if (Array.isArray(tr))
    return tr as Record<string, unknown>[]
  if (typeof tr === 'object') {
    const o = tr as Record<string, unknown>
    if (Array.isArray(o.collection))
      return o.collection as Record<string, unknown>[]
    if (Array.isArray(o.tracks))
      return o.tracks as Record<string, unknown>[]
  }
  return []
}

export function normalizeSoundcloudTrackDetail(raw: Record<string, unknown>): SoundcloudTrackPageDetail | null {
  const base = normalizeSoundcloudSearchItem(raw)
  if (!base)
    return null
  const playbackCount = typeof raw.playback_count === 'number' ? raw.playback_count : 0
  const createdAt = typeof raw.created_at === 'string' ? raw.created_at : ''
  const genre = typeof raw.genre === 'string' ? raw.genre.trim() : ''
  const artwork = typeof raw.artwork_url === 'string' ? raw.artwork_url : ''
  const coverHero = artwork ? scArtworkUrl(artwork, 't500x500') : base.cover
  const purchaseTitle = typeof raw.purchase_title === 'string' ? raw.purchase_title.trim() : ''
  const album = purchaseTitle || base.album
  return {
    ...base,
    album,
    coverHero,
    playbackCount,
    createdAt,
    genre,
  }
}

export function normalizeSoundcloudSearchItem(
  raw: Record<string, unknown>,
  opts?: { albumFallback?: string, coverFallback?: string },
): SoundcloudQueueTrack | null {
  const id = typeof raw.id === 'number' ? raw.id : Number(raw.id)
  if (!Number.isFinite(id))
    return null
  const permalink = typeof raw.permalink_url === 'string' ? raw.permalink_url : ''
  if (!permalink)
    return null
  const title = typeof raw.title === 'string' ? raw.title : '—'
  const user = raw.user
  const artistId = soundcloudUserIdFromRaw(user, raw)
  const userObj = user && typeof user === 'object' ? user as Record<string, unknown> : undefined
  const artist
    = typeof userObj?.username === 'string'
      ? userObj.username
      : typeof userObj?.permalink === 'string'
        ? userObj.permalink
        : '—'
  const durMs
    = typeof raw.duration === 'number'
      ? raw.duration
      : typeof raw.full_duration === 'number'
        ? raw.full_duration
        : 0
  const art = typeof raw.artwork_url === 'string' && raw.artwork_url.trim()
    ? raw.artwork_url.replace('-large', '-t200x200')
    : ''
  const playbackCount = typeof raw.playback_count === 'number' ? raw.playback_count : undefined
  const genreRaw = typeof raw.genre === 'string' ? raw.genre.trim() : ''
  const tagListRaw = typeof raw.tag_list === 'string' ? raw.tag_list.trim() : ''
  const tags = tagListRaw
    ? [...new Set(tagListRaw.split(/\s+/).map(s => s.trim()).filter(Boolean))].slice(0, 8)
    : undefined
  const purchaseTitle = typeof raw.purchase_title === 'string' ? raw.purchase_title.trim() : ''
  const albumFallback = opts?.albumFallback?.trim() ?? ''
  const album = purchaseTitle || albumFallback || 'Soundflow'
  const cover = art || opts?.coverFallback?.trim() || ''
  return {
    id,
    title,
    artist,
    artistId,
    album,
    time: formatMmSs(durMs),
    permalink_url: permalink,
    cover,
    durationMs: durMs > 0 ? durMs : undefined,
    playbackCount,
    genre: genreRaw || undefined,
    tags,
  }
}

export async function fetchSoundcloudTracks(q: string, limit = 24): Promise<SoundcloudQueueTrack[]> {
  const res = await $fetch<Record<string, unknown>>(
    `/api/soundcloud/search?q=${encodeURIComponent(q)}&limit=${limit}`,
  )
  const rawCol = res.collection
  const col = Array.isArray(rawCol)
    ? rawCol as Record<string, unknown>[]
    : []
  return col.map(raw => normalizeSoundcloudSearchItem(raw)).filter((x): x is SoundcloudQueueTrack => x !== null)
}

const SOUNDCLOUD_GENRE_RU: Record<string, string> = {
  'hip hop': 'Хип-хоп',
  'hip-hop': 'Хип-хоп',
  'hiphop': 'Хип-хоп',
  'rnb': 'R&B',
  'r&b': 'R&B',
  'rap': 'Рэп',
  'drill': 'Дрилл',
  'trap': 'Трэп',
  'electronic trap': 'Электроника / Trap',
  'trap electronic': 'Электроника / Trap',
  'edm trap': 'Электроника / Trap',
  'drift phonk': 'Дрифт-фонк',
  'phonk drift': 'Дрифт-фонк',
  'brazil phonk': 'Фонк',
  'dark phonk': 'Фонк',
  'aggressive phonk': 'Дрифт-фонк',
  'soundcloud rap': 'SoundCloud Rap',
  'cloud rap': 'SoundCloud Rap',
  'lo-fi rap': 'Lo-fi Rap',
  'lofi rap': 'Lo-fi Rap',
  'pop': 'Поп',
  'rock': 'Рок',
  'indie': 'Инди',
  'indie rock': 'Инди-рок',
  'electronic': 'Электроника',
  'house': 'Хаус',
  'dance': 'Дэнс',
  'dancehall': 'Дэнсхолл',
  'phonk': 'Фонк',
  'edm': 'EDM',
  'techno': 'Техно',
  'latin': 'Латина',
  'reggaeton': 'Реггетон',
  'shanson': 'Шансон',
  'folk': 'Фолк',
  'jazz': 'Джаз',
  'soul': 'Соул',
  'metal': 'Метал',
  'punk': 'Панк',
  'country': 'Кантри',
  'alternative': 'Альтернатива',
  'alternative rock': 'Альтернативный рок',
  'deep house': 'Дип-хаус',
  'tech house': 'Тек-хаус',
  'dubstep': 'Дабстеп',
  'ambient': 'Эмбиент',
  'classical': 'Классика',
  'soundtrack': 'Саундтрек',
}

export function formatSoundcloudGenreRu(raw: string): string {
  const k = raw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  const direct = SOUNDCLOUD_GENRE_RU[k]
  if (direct)
    return direct
  if (k.includes('drift') && k.includes('phonk'))
    return 'Дрифт-фонк'
  if ((k.includes('soundcloud') && k.includes('rap')) || k === 'cloud rap' || k.includes('cloud rap'))
    return 'SoundCloud Rap'
  if ((k.includes('lofi') || k.includes('lo-fi')) && k.includes('rap'))
    return 'Lo-fi Rap'
  if (k.includes('trap') && (k.includes('electronic') || k.includes('edm') || k.includes('future')))
    return 'Электроника / Trap'
  return raw
}

export function collectTrackGenreLabels(tracks: SoundcloudQueueTrack[], max = 14): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of tracks) {
    const parts: string[] = []
    if (t.genre?.trim())
      parts.push(t.genre.trim())
    if (t.tags?.length) {
      for (const x of t.tags) {
        if (x.trim())
          parts.push(x.trim())
      }
    }
    for (const p of parts) {
      const key = p.toLowerCase()
      if (seen.has(key))
        continue
      seen.add(key)
      out.push(formatSoundcloudGenreRu(p))
      if (out.length >= max)
        return out
    }
  }
  return out
}

export async function fetchSoundcloudTrackById(id: number): Promise<SoundcloudTrackPageDetail | null> {
  const raw = await $fetch<Record<string, unknown>>(`/api/soundcloud/track?id=${encodeURIComponent(String(id))}`)
  return normalizeSoundcloudTrackDetail(raw)
}

export async function fetchSoundcloudUsers(q: string, limit = 24): Promise<SoundcloudUserSummary[]> {
  const res = await $fetch<Record<string, unknown>>(
    `/api/soundcloud/users?q=${encodeURIComponent(q)}&limit=${limit}`,
  )
  const rawCol = res.collection
  const col = Array.isArray(rawCol)
    ? rawCol as Record<string, unknown>[]
    : []
  return col.map(normalizeSoundcloudUser).filter((x): x is SoundcloudUserSummary => x !== null)
}

/** Нормализация @username для сравнения (`og-buda` → `ogbuda`). */
export function soundcloudUsernameCompact(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase().replace(/[\s_-]+/g, '')
}

export function soundcloudUserMatchesUsername(u: SoundcloudUserSummary, username: string): boolean {
  const want = soundcloudUsernameCompact(username)
  if (!want)
    return false
  const keys = [u.username, u.fullName].map(soundcloudUsernameCompact).filter(Boolean)
  return keys.some(k => k === want)
}

/** Профиль по @username — resolve `https://soundcloud.com/{username}`. */
export async function fetchSoundcloudUserByUsername(username: string): Promise<SoundcloudUserSummary | null> {
  const handle = username.trim().replace(/^@+/, '')
  if (!handle)
    return null
  try {
    const raw = await $fetch<Record<string, unknown>>(
      `/api/soundcloud/resolve?url=${encodeURIComponent(`https://soundcloud.com/${handle}`)}`,
    )
    return normalizeSoundcloudUser(raw)
  }
  catch {
    return null
  }
}

/**
 * Resolve по вариантам ника в URL (`soundcloud.com/handle`).
 * Успешный resolve по handle считаем верным — display name на SC часто не совпадает с URL
 * (fortunasound → «FORTUNA 812», deaddynastyph → «PHARAOH»).
 */
export async function fetchSoundcloudUserByHandles(
  wantUsername: string,
  handles: string[],
): Promise<SoundcloudUserSummary | null> {
  if (!wantUsername.trim())
    return null

  for (const h of handles) {
    const handle = h.trim().replace(/^@+/, '')
    if (!handle)
      continue
    const u = await fetchSoundcloudUserByUsername(handle)
    if (u)
      return u
  }

  try {
    const batch = await fetchSoundcloudUsers(handles[0] ?? wantUsername, 20)
    return batch.find(u => soundcloudUserMatchesUsername(u, wantUsername)) ?? null
  }
  catch {
    return null
  }
}

export async function fetchSoundcloudUserById(id: number): Promise<SoundcloudUserPageDetail | null> {
  const raw = await $fetch<Record<string, unknown>>(`/api/soundcloud/user?id=${encodeURIComponent(String(id))}`)
  return normalizeSoundcloudUserDetail(raw)
}

export async function fetchSoundcloudUserTracks(userId: number, limit = 40): Promise<SoundcloudQueueTrack[]> {
  const res = await $fetch<Record<string, unknown>>(
    `/api/soundcloud/user-tracks?id=${encodeURIComponent(String(userId))}&limit=${limit}`,
  )
  const rawCol = res.collection
  const col = Array.isArray(rawCol)
    ? rawCol as Record<string, unknown>[]
    : []
  return col.map(raw => normalizeSoundcloudSearchItem(raw)).filter((x): x is SoundcloudQueueTrack => x !== null)
}

export async function fetchSoundcloudPlaylists(q: string, limit = 20): Promise<SoundcloudPlaylistSummary[]> {
  const res = await $fetch<Record<string, unknown>>(
    `/api/soundcloud/playlists?q=${encodeURIComponent(q)}&limit=${limit}`,
  )
  const rawCol = res.collection
  const col = Array.isArray(rawCol)
    ? rawCol as Record<string, unknown>[]
    : []
  return col.map(normalizeSoundcloudPlaylist).filter((x): x is SoundcloudPlaylistSummary => x !== null)
}

export async function fetchSoundcloudPlaylistDetail(id: number): Promise<{ playlist: SoundcloudPlaylistSummary | null, tracks: SoundcloudQueueTrack[] }> {
  const raw = await $fetch<Record<string, unknown>>(`/api/soundcloud/playlist?id=${encodeURIComponent(String(id))}`)
  const playlist = normalizeSoundcloudPlaylist(raw)
  const rawTracks = extractPlaylistTracksFromRaw(raw)
  const albumFallback = playlist?.title && playlist.title !== '—' ? playlist.title : undefined
  const coverFallback = playlist?.cover || undefined
  const tracks = rawTracks
    .map(t => normalizeSoundcloudSearchItem(t, { albumFallback, coverFallback }))
    .filter((x): x is SoundcloudQueueTrack => x !== null)
  return { playlist, tracks }
}
