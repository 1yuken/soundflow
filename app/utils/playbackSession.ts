import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'

const STORAGE_KEY = 'soundflow-playback-session'
const SCHEMA_VERSION = 1 as const

export type PlaybackSessionPayload = {
  v: typeof SCHEMA_VERSION
  positionMs: number
  wasPlaying: boolean
  savedAt: number
  track: SoundcloudQueueTrack
}

function normalizeStoredTrack(raw: unknown): SoundcloudQueueTrack | null {
  if (!raw || typeof raw !== 'object')
    return null
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'number' ? o.id : Number(o.id)
  if (!Number.isFinite(id) || id <= 0)
    return null
  const permalink_url = typeof o.permalink_url === 'string' ? o.permalink_url : ''
  if (!permalink_url.trim())
    return null
  const durationMs = typeof o.durationMs === 'number' && o.durationMs > 0 ? o.durationMs : undefined
  const artistIdRaw = o.artistId
  const artistIdNum = typeof artistIdRaw === 'number' ? artistIdRaw : Number(artistIdRaw)
  const artistId = Number.isFinite(artistIdNum) && artistIdNum > 0 ? artistIdNum : undefined
  return {
    id,
    title: typeof o.title === 'string' ? o.title : '—',
    artist: typeof o.artist === 'string' ? o.artist : '—',
    artistId,
    album: typeof o.album === 'string' ? o.album : '',
    time: typeof o.time === 'string' ? o.time : '0:00',
    permalink_url,
    cover: typeof o.cover === 'string' ? o.cover : '',
    durationMs,
  }
}

export function readPlaybackSession(): PlaybackSessionPayload | null {
  if (!import.meta.client)
    return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw)
      return null
    const data = JSON.parse(raw) as unknown
    if (!data || typeof data !== 'object')
      return null
    const o = data as Record<string, unknown>
    if (o.v !== SCHEMA_VERSION)
      return null
    const track = normalizeStoredTrack(o.track)
    if (!track)
      return null
    const positionMs = typeof o.positionMs === 'number' ? Math.max(0, o.positionMs) : 0
    const wasPlaying = Boolean(o.wasPlaying)
    return {
      v: SCHEMA_VERSION,
      positionMs,
      wasPlaying,
      savedAt: typeof o.savedAt === 'number' ? o.savedAt : Date.now(),
      track,
    }
  }
  catch {
    return null
  }
}

export type WritePlaybackSessionInput = {
  track: SoundcloudQueueTrack
  positionMs: number
  wasPlaying: boolean
  savedAt?: number
}

export function writePlaybackSession(payload: WritePlaybackSessionInput) {
  if (!import.meta.client)
    return
  try {
    const full: PlaybackSessionPayload = {
      v: SCHEMA_VERSION,
      positionMs: payload.positionMs,
      wasPlaying: payload.wasPlaying,
      savedAt: payload.savedAt ?? Date.now(),
      track: payload.track,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(full))
  }
  catch {
    // квота / приватный режим
  }
}

export function clearPlaybackSession() {
  if (!import.meta.client)
    return
  try {
    localStorage.removeItem(STORAGE_KEY)
  }
  catch {
    // ignore
  }
}
