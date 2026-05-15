import type { ProfileStatsDto } from '#shared/profileStats'
import { getPool } from './db'

const WEEK_LEN = 7
const EMPTY_WEEK = () => Array.from({ length: WEEK_LEN }, () => 0)

function utcYmd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Понедельник текущей недели (UTC), YYYY-MM-DD */
function utcMondayYmd(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const date = d.getUTCDate()
  const dow = d.getUTCDay()
  const delta = dow === 0 ? -6 : 1 - dow
  const mon = new Date(Date.UTC(y, m, date + delta))
  return utcYmd(mon)
}

/** 0 = пн … 6 = вс (UTC) */
function utcWeekdayMon0(d = new Date()): number {
  const dow = d.getUTCDay()
  return dow === 0 ? 6 : dow - 1
}

function parseWeekSeconds(raw: unknown): number[] {
  if (!Array.isArray(raw))
    return EMPTY_WEEK()
  const out = EMPTY_WEEK()
  for (let i = 0; i < WEEK_LEN; i++) {
    const v = raw[i]
    out[i] = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0
  }
  return out
}

function bigIntToNumber(v: unknown): number {
  if (typeof v === 'bigint')
    return Number(v > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : v)
  if (typeof v === 'number' && Number.isFinite(v))
    return Math.max(0, Math.floor(v))
  if (typeof v === 'string' && v.length)
    return Math.max(0, Math.floor(Number(v)) || 0)
  return 0
}

function currentMonthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function yesterdayYmd(todayYmd: string): string {
  const t = new Date(`${todayYmd}T12:00:00.000Z`)
  t.setUTCDate(t.getUTCDate() - 1)
  return utcYmd(t)
}

type StatsRow = {
  likes_count: number
  listen_seconds: unknown
  tracks_month: number
  tracks_month_key: string
  playlists_count: number
  downloads_count: number
  streak_days: number
  last_listen_date: string | null
  week_key: string
  week_seconds: unknown
}

function rowToDto(r: StatsRow): ProfileStatsDto {
  return {
    likesCount: Math.max(0, r.likes_count | 0),
    listenSeconds: bigIntToNumber(r.listen_seconds),
    tracksMonth: Math.max(0, r.tracks_month | 0),
    playlistsCount: Math.max(0, r.playlists_count | 0),
    downloadsCount: Math.max(0, r.downloads_count | 0),
    streakDays: Math.max(0, r.streak_days | 0),
    weekSeconds: parseWeekSeconds(r.week_seconds),
  }
}

export async function ensureUserStatsRow(userId: string): Promise<void> {
  await getPool().query(
    `INSERT INTO user_stats (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  )
}

export async function incrementDownloadsCount(userId: string): Promise<void> {
  await ensureUserStatsRow(userId)
  await getPool().query(
    `UPDATE user_stats SET downloads_count = downloads_count + 1 WHERE user_id = $1`,
    [userId],
  )
}

export async function decrementDownloadsCount(userId: string): Promise<void> {
  await ensureUserStatsRow(userId)
  await getPool().query(
    `UPDATE user_stats SET downloads_count = GREATEST(0, downloads_count - 1) WHERE user_id = $1`,
    [userId],
  )
}

export async function incrementLikesCount(userId: string): Promise<void> {
  await ensureUserStatsRow(userId)
  await getPool().query(
    `UPDATE user_stats SET likes_count = likes_count + 1 WHERE user_id = $1`,
    [userId],
  )
}

export async function decrementLikesCount(userId: string): Promise<void> {
  await ensureUserStatsRow(userId)
  await getPool().query(
    `UPDATE user_stats SET likes_count = GREATEST(0, likes_count - 1) WHERE user_id = $1`,
    [userId],
  )
}

export async function getProfileStatsDto(userId: string): Promise<ProfileStatsDto> {
  await ensureUserStatsRow(userId)
  const res = await getPool().query<StatsRow>(
    `SELECT likes_count, listen_seconds, tracks_month, tracks_month_key,
            playlists_count, downloads_count, streak_days, last_listen_date,
            week_key, week_seconds
     FROM user_stats WHERE user_id = $1`,
    [userId],
  )
  const r = res.rows[0]
  if (!r)
    throw createError({ statusCode: 500, statusMessage: 'Статистика недоступна' })
  return rowToDto(r)
}

export async function recordListenSeconds(userId: string, seconds: number): Promise<ProfileStatsDto> {
  const add = Math.min(600, Math.max(0, Math.floor(seconds)))
  if (add < 1)
    return getProfileStatsDto(userId)

  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO user_stats (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    )
    const lock = await client.query<StatsRow>(
      `SELECT likes_count, listen_seconds, tracks_month, tracks_month_key,
              playlists_count, downloads_count, streak_days, last_listen_date,
              week_key, week_seconds
       FROM user_stats WHERE user_id = $1 FOR UPDATE`,
      [userId],
    )
    const cur = lock.rows[0]
    if (!cur) {
      await client.query('ROLLBACK')
      throw createError({ statusCode: 500, statusMessage: 'Статистика недоступна' })
    }

    const listenSeconds = bigIntToNumber(cur.listen_seconds) + add
    const thisWeekKey = utcMondayYmd()
    let week = parseWeekSeconds(cur.week_seconds)
    if (cur.week_key !== thisWeekKey) {
      week = EMPTY_WEEK()
    }
    const idx = utcWeekdayMon0()
    week[idx] = (week[idx] ?? 0) + add

    const monthKey = currentMonthKey()
    let tracksMonth = cur.tracks_month | 0
    if (cur.tracks_month_key !== monthKey) {
      tracksMonth = 0
    }
    if (add >= 30)
      tracksMonth += 1

    const today = utcYmd(new Date())
    const last = cur.last_listen_date
    let streak = cur.streak_days | 0
    if (last !== today) {
      if (!last)
        streak = 1
      else if (last === yesterdayYmd(today))
        streak += 1
      else
        streak = 1
    }

    await client.query(
      `UPDATE user_stats SET
        listen_seconds = $2::bigint,
        week_key = $3,
        week_seconds = $4::jsonb,
        tracks_month = $5,
        tracks_month_key = $6,
        streak_days = $7,
        last_listen_date = $8::date
       WHERE user_id = $1`,
      [
        userId,
        String(listenSeconds),
        thisWeekKey,
        JSON.stringify(week),
        tracksMonth,
        monthKey,
        streak,
        today,
      ],
    )
    await client.query('COMMIT')

    return {
      likesCount: Math.max(0, cur.likes_count | 0),
      listenSeconds,
      tracksMonth,
      playlistsCount: Math.max(0, cur.playlists_count | 0),
      downloadsCount: Math.max(0, cur.downloads_count | 0),
      streakDays: streak,
      weekSeconds: week,
    }
  }
  catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  }
  finally {
    client.release()
  }
}
