import type { H3Event } from 'h3'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { getSessionUser } from '../utils/authUser'
import { incrementDownloadsCount } from '../utils/profileStatsDb'
import {
  ensureUserTracksStorage,
  insertUserTrack,
  resolveStoredTrackPath,
} from '../utils/userTracksDb'

const MAX_BYTES = 25 * 1024 * 1024
const ALLOWED_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.webm'])

function sanitizeText(s: string, max: number): string {
  const t = s.trim().replace(/\s+/g, ' ')
  return t.length > max ? t.slice(0, max) : t
}

/** Кавычки в boundary ломают разбор multipart в h3. */
function normalizeMultipartContentTypeHeader(event: H3Event) {
  const h = event.node.req.headers['content-type']
  if (typeof h !== 'string' || !h.toLowerCase().includes('multipart/form-data'))
    return
  const fixed = h.replace(/\bboundary=\s*["']([^"';\r\n]+)["']/gi, 'boundary=$1')
  if (fixed !== h)
    event.node.req.headers['content-type'] = fixed
}

function isAudioMimeForExt(mime: string, ext: string): boolean {
  if (mime.startsWith('audio/'))
    return true
  if (mime === 'application/octet-stream')
    return true
  if (ext === '.m4a' && (mime === 'video/mp4' || mime === 'audio/mp4'))
    return true
  if (!mime && ALLOWED_EXT.has(ext))
    return true
  return false
}

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  const user = await getSessionUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Не авторизован' })

  normalizeMultipartContentTypeHeader(event)

  const parts = await readMultipartFormData(event)
  if (!parts?.length)
    throw createError({ statusCode: 400, statusMessage: 'Пустое тело запроса' })

  const filePart = parts.find(p => p.name === 'file' && p.filename && p.data?.length)
  if (!filePart?.data?.length || !filePart.filename)
    throw createError({ statusCode: 400, statusMessage: 'Добавьте файл (поле file)' })

  if (filePart.data.length > MAX_BYTES)
    throw createError({ statusCode: 400, statusMessage: 'Файл не более 25 МБ' })

  const mimeRaw = (filePart.type || 'application/octet-stream').toLowerCase()
  const rawExt = extname(filePart.filename).toLowerCase()
  const ext = ALLOWED_EXT.has(rawExt) ? rawExt : '.bin'
  if (ext === '.bin')
    throw createError({ statusCode: 400, statusMessage: 'Формат: mp3, wav, m4a, aac, ogg, flac, webm' })

  if (!isAudioMimeForExt(mimeRaw, ext))
    throw createError({ statusCode: 400, statusMessage: 'Нужен аудиофайл' })

  const titlePart = parts.find(p => p.name === 'title')?.data?.toString('utf8')
  const artistPart = parts.find(p => p.name === 'artist')?.data?.toString('utf8')
  const albumPart = parts.find(p => p.name === 'album')?.data?.toString('utf8')
  const durationRaw = parts.find(p => p.name === 'durationMs')?.data?.toString('utf8')
  const durationMs = Math.max(0, Math.floor(Number(durationRaw) || 0))

  const baseName = filePart.filename.replace(/\.[^/.]+$/, '').trim() || 'Трек'
  const title = sanitizeText(titlePart || baseName, 300) || 'Трек'
  const artist = sanitizeText(artistPart || user.displayName || 'Я', 200)
  const album = sanitizeText(albumPart || 'Загрузки', 300)

  const mimeStored = mimeRaw || 'application/octet-stream'
  const storageFilename = `${randomUUID()}${ext}`
  await ensureUserTracksStorage()
  const diskPath = resolveStoredTrackPath(storageFilename)
  await writeFile(diskPath, filePart.data)

  const id = await insertUserTrack({
    userId: user.id,
    title,
    artist,
    album,
    durationMs,
    mime: mimeStored,
    fileSize: filePart.data.length,
    storageFilename,
  })
  if (!id)
    throw createError({ statusCode: 500, statusMessage: 'Не удалось сохранить запись' })

  try {
    await incrementDownloadsCount(user.id)
  }
  catch (e) {
    console.error('[user-tracks.post] incrementDownloadsCount', e)
  }

  return { id, title, artist, album, durationMs, createdAt: new Date().toISOString() }
})
