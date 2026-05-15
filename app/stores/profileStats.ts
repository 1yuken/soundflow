import type { ProfileStatsDto } from '#shared/profileStats'

const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const

function formatIntRu(n: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.max(0, Math.floor(n)))
}

function weekSecondsToBars(week: number[]): { day: string, percent: number }[] {
  const max = Math.max(1, ...week.map(s => Math.max(0, s)))
  return week.map((sec, i) => ({
    day: WEEKDAY_LABELS[i] ?? '—',
    percent: Math.round(Math.max(8, (Math.max(0, sec) / max) * 100)),
  }))
}

const fetchAuth = { credentials: 'include' as const }

export const useProfileStatsStore = defineStore('profileStats', () => {
  const likesCount = ref(0)
  const listenSeconds = ref(0)
  const tracksMonth = ref(0)
  const playlistsCount = ref(0)
  const downloadsCount = ref(0)
  const streakDays = ref(0)
  const weekSeconds = ref<number[]>([0, 0, 0, 0, 0, 0, 0])

  const loading = ref(false)

  function applyDto(d: ProfileStatsDto) {
    likesCount.value = d.likesCount
    listenSeconds.value = d.listenSeconds
    tracksMonth.value = d.tracksMonth
    playlistsCount.value = d.playlistsCount
    downloadsCount.value = d.downloadsCount
    streakDays.value = d.streakDays
    weekSeconds.value = d.weekSeconds.length === 7 ? [...d.weekSeconds] : [0, 0, 0, 0, 0, 0, 0]
  }

  function reset() {
    applyDto({
      likesCount: 0,
      listenSeconds: 0,
      tracksMonth: 0,
      playlistsCount: 0,
      downloadsCount: 0,
      streakDays: 0,
      weekSeconds: [0, 0, 0, 0, 0, 0, 0],
    })
  }

  async function fetchStats(): Promise<void> {
    loading.value = true
    try {
      const d = await $fetch<ProfileStatsDto>('/api/profile/stats', fetchAuth)
      applyDto(d)
    }
    catch {
      reset()
    }
    finally {
      loading.value = false
    }
  }

  /** Сообщить серверу накопленные секунды прослушивания (SoundCloud и т.д.) */
  async function reportListenSeconds(seconds: number): Promise<void> {
    if (seconds < 1)
      return
    try {
      const d = await $fetch<ProfileStatsDto>('/api/profile/stats/record-listen', {
        method: 'POST',
        body: { seconds },
        ...fetchAuth,
      })
      applyDto(d)
    }
    catch {
      // не блокируем плеер при ошибке статистики
    }
  }

  const listenHoursRounded = computed(() => Math.floor(listenSeconds.value / 3600))

  const statCards = computed(() => [
    { label: 'Поставлено лайков', value: formatIntRu(likesCount.value), icon: 'heart' as const },
    { label: 'Часов прослушивания', value: formatIntRu(listenHoursRounded.value), icon: 'timer' as const },
    { label: 'Треков за месяц', value: formatIntRu(tracksMonth.value), icon: 'play' as const },
    { label: 'Плейлистов', value: formatIntRu(playlistsCount.value), icon: 'list' as const },
    { label: 'Загрузок', value: formatIntRu(downloadsCount.value), icon: 'download' as const },
    { label: 'Дней подряд со звуком', value: formatIntRu(streakDays.value), icon: 'star' as const },
  ])

  const weeklyActivity = computed(() => weekSecondsToBars(weekSeconds.value))

  return {
    likesCount,
    listenSeconds,
    tracksMonth,
    playlistsCount,
    downloadsCount,
    streakDays,
    weekSeconds,
    loading,
    statCards,
    weeklyActivity,
    fetchStats,
    reportListenSeconds,
    applyDto,
    reset,
  }
})
