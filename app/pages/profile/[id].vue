<script setup lang="ts">
const { addCurrentToQueue } = useSitePlayerQueueEvents()
import type { PublicUserProfileDto } from '#shared/userProfile'

const route = useRoute()
const profileUserId = computed(() => String(route.params.id ?? '').trim())

const { user: authUser, refreshUser } = useAuth()
const profileStats = useProfileStatsStore()
const userPrefs = useUserSettingsStore()
const favoriteStore = useFavoriteTracksStore()
const { tracks: favoriteTracks, loading: favoritesLoading } = storeToRefs(favoriteStore)

const isOwnProfile = computed(() => !!authUser.value && authUser.value.id === profileUserId.value)

const publicProfile = ref<PublicUserProfileDto | null>(null)
const profileLoadError = ref<'not_found' | 'error' | null>(null)

/** Пока не загрузили auth и профиль по id. */
const pageResolved = ref(false)

function formatRegisteredAt(iso: string) {
  return new Date(iso).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

async function loadPublicProfile() {
  profileLoadError.value = null
  publicProfile.value = null
  if (!profileUserId.value) {
    profileLoadError.value = 'not_found'
    return
  }
  try {
    const d = await $fetch<PublicUserProfileDto>(`/api/users/${encodeURIComponent(profileUserId.value)}`)
    publicProfile.value = d
    profileStats.applyDto(d.stats)
    profileBioDraft.value = isOwnProfile.value
      ? (userPrefs.profileBio ?? d.profileBio ?? '')
      : (d.profileBio ?? '')
  }
  catch (e: unknown) {
    const status = e && typeof e === 'object' && 'statusCode' in e
      ? Number((e as { statusCode: number }).statusCode)
      : 0
    profileLoadError.value = status === 404 ? 'not_found' : 'error'
  }
}

onMounted(async () => {
  if (!authUser.value)
    await refreshUser()
  await loadPublicProfile()
  pageResolved.value = true
  if (isOwnProfile.value && authUser.value) {
    void userPrefs.fetchSettings()
    await favoriteStore.fetchList()
    syncProfileBioDraft()
  }
})

watch(profileUserId, async () => {
  pageResolved.value = false
  await loadPublicProfile()
  pageResolved.value = true
  if (isOwnProfile.value && authUser.value)
    await favoriteStore.fetchList()
})

watch(authUser, async (cur, prev) => {
  if (cur && !prev && isOwnProfile.value) {
    void userPrefs.fetchSettings()
    syncProfileBioDraft()
    await favoriteStore.fetchList()
  }
  if (!cur) {
    favoriteStore.reset()
    profileBioDraft.value = publicProfile.value?.profileBio ?? ''
    profileBioMessage.value = null
  }
})

const profileIdentity = computed(() => {
  const p = publicProfile.value
  if (!p)
    return null
  return {
    name: p.displayName,
    email: isOwnProfile.value ? authUser.value?.email ?? null : null,
    avatar: (isOwnProfile.value ? userPrefs.avatarDataUrl : null) ?? p.avatarDataUrl ?? '/img/profile-img.png',
    registeredAt: formatRegisteredAt(p.createdAt),
  }
})

useSoundflowSeo({
  title: () => {
    const name = profileIdentity.value?.name?.trim()
    return name ? soundflowPageTitle(name) : soundflowPageTitle('Профиль')
  },
  description: () => {
    const p = publicProfile.value
    const name = profileIdentity.value?.name?.trim()
    if (!name)
      return 'Профиль пользователя SoundFlow.'
    const bits = [`Профиль ${name} на SoundFlow`]
    const likes = p?.stats?.likesCount
    if (typeof likes === 'number' && likes > 0)
      bits.push(`${new Intl.NumberFormat('ru-RU').format(likes)} в избранном`)
    bits.push('статистика прослушиваний и активность')
    return `${bits.join(': ')}.`
  },
})

const displayedProfileBio = computed(() => {
  if (isOwnProfile.value)
    return userPrefs.profileBio ?? publicProfile.value?.profileBio ?? ''
  return publicProfile.value?.profileBio ?? ''
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { headerSearchQuery, headerSearchHits, onHeaderSearchPick } = useSoundflowSiteHeaderSearch()
const { showInitialPlayerShell } = useSitePlayerShellLoading()

const tracks = Array.from({ length: 11 }, (_, index) => ({
  id: index + 1,
  title: 'Dawn FM',
  artist: 'Gates89',
  album: 'MUSIC',
  time: '5:15',
}))

const filteredTracks = computed(() => {
  const q = headerSearchQuery.value.trim().toLowerCase()
  if (!q)
    return tracks
  return tracks.filter((t) =>
    `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(q),
  )
})

const currentTrackId = ref(1)
const isPlaying = ref(false)
const transport = usePlayerTransportStore()
const { shuffleEnabled, repeatMode } = storeToRefs(transport)

const {
  barTrack,
  displayTime,
  scProgress,
  uiPlaying,
  togglePlayback: toggleDeckPlayback,
  onPlayerSeek: seekDeck,
  skipNext: skipDeckNext,
  skipPrev: skipDeckPrev,
  trackPageId,
  coverSrc,
} = useSitePlayerDeck(filteredTracks, currentTrackId, shuffleEnabled, isPlaying)

const { preferUploadPlayer, uploadTrackMeta, uploadPlayer } = useUserUploadPlayerIfActive()

const sitePlayerTitle = computed(() => {
  if (preferUploadPlayer.value && uploadTrackMeta.value)
    return uploadTrackMeta.value.title
  return barTrack.value.title
})

const sitePlayerArtist = computed(() => {
  if (preferUploadPlayer.value && uploadTrackMeta.value)
    return uploadTrackMeta.value.artist
  return barTrack.value.artist
})

const siteDisplayTime = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.displayTime.value
  return displayTime.value
})

const siteScProgress = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.scProgress.value
  return scProgress.value
})

const siteUiPlaying = computed(() => {
  if (preferUploadPlayer.value && uploadPlayer)
    return uploadPlayer.isPlaying.value
  return uiPlaying.value
})

const siteCoverSrc = computed(() => {
  if (preferUploadPlayer.value)
    return ''
  return coverSrc.value
})

const siteTrackPageId = computed(() => {
  if (preferUploadPlayer.value)
    return undefined
  return trackPageId.value
})

async function togglePlayback() {
  if (preferUploadPlayer.value && uploadPlayer)
    await uploadPlayer.toggleUploadPlayback()
  else
    await toggleDeckPlayback()
}

function onPlayerSeek(ratio: number) {
  if (preferUploadPlayer.value && uploadPlayer)
    uploadPlayer.onPlayerSeek(ratio)
  else
    void seekDeck(ratio)
}

function skipNext() {
  if (preferUploadPlayer.value && uploadPlayer)
    uploadPlayer.skipNext()
  else
    skipDeckNext()
}

function skipPrev() {
  if (preferUploadPlayer.value && uploadPlayer)
    uploadPlayer.skipPrev()
  else
    skipDeckPrev()
}

watch(filteredTracks, (list) => {
  if (!list.length)
    return
  const first = list[0]
  if (!first)
    return
  if (!list.some(t => t.id === currentTrackId.value))
    currentTrackId.value = first.id
})

function toggleShuffle() {
  transport.toggleShuffle()
}

function cycleRepeat() {
  transport.cycleRepeat()
}

const activeProfileTab = ref<'preferences' | 'liked'>('preferences')

const PROFILE_BIO_MAX = 2000
const profileBioDraft = ref('')
const profileBioSaving = ref(false)
const profileBioMessage = ref<string | null>(null)

function syncProfileBioDraft() {
  profileBioDraft.value = userPrefs.profileBio ?? ''
}

const profileBioDirty = computed(() => {
  const saved = (userPrefs.profileBio ?? '').trim()
  return profileBioDraft.value.trim() !== saved
})

async function saveProfileBio() {
  if (!profileBioDirty.value || profileBioSaving.value)
    return
  profileBioMessage.value = null
  profileBioSaving.value = true
  const text = profileBioDraft.value.trim()
  const ok = await userPrefs.savePartial({ profileBio: text.length ? text : null })
  profileBioSaving.value = false
  if (ok) {
    syncProfileBioDraft()
    if (publicProfile.value)
      publicProfile.value = { ...publicProfile.value, profileBio: userPrefs.profileBio }
    profileBioMessage.value = 'Сохранено'
  }
  else {
    profileBioMessage.value = userPrefs.error ?? 'Не удалось сохранить'
  }
}

watch(() => userPrefs.profileBio, () => {
  if (!profileBioDirty.value)
    syncProfileBioDraft()
})

const PREF_PREVIEW_LIMIT = 12

/** Не показываем как «альбом» служебные подписи SoundCloud. */
function isMeaningfulAlbumName(name: string) {
  const n = name.trim().toLowerCase()
  return n.length > 0 && n !== '—' && n !== 'soundcloud' && n !== 'soundflow'
}

type PreferenceChip = { label: string, cover: string, trackId?: number }
type PreferenceSection = { title: string, shape: string, items: PreferenceChip[] }

/** Сводка: альбомы/плейлисты и одиночные треки. Без блока «Артисты» — лайк трека ≠ подписка на артиста. */
const preferenceSections = computed((): PreferenceSection[] => {
  const rows = favoriteTracks.value
  const albums = new Map<string, string>()
  const standaloneTracks = new Map<number, PreferenceChip>()

  for (const row of rows) {
    const album = row.album?.trim() ?? ''
    const cover = row.cover?.trim() ?? ''

    if (album && isMeaningfulAlbumName(album)) {
      if (!albums.has(album))
        albums.set(album, cover)
      continue
    }

    const title = row.title?.trim() || '—'
    standaloneTracks.set(row.soundcloudTrackId, {
      label: title,
      cover,
      trackId: row.soundcloudTrackId,
    })
  }

  const albumItems: PreferenceChip[] = [...albums.entries()]
    .slice(0, PREF_PREVIEW_LIMIT)
    .map(([label, cover]) => ({ label, cover }))

  const trackItems: PreferenceChip[] = [...standaloneTracks.values()]
    .slice(0, PREF_PREVIEW_LIMIT)

  return [
    { title: 'Альбомы и плейлисты', shape: 'rounded-xl', items: albumItems },
    { title: 'Треки', shape: 'rounded-xl', items: trackItems },
  ]
})

const hasFavoritePreferences = computed(() =>
  preferenceSections.value.some(s => s.items.length > 0),
)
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
          :time="siteDisplayTime"
          :cover-src="siteCoverSrc"
          :track-page-id="siteTrackPageId"
          :progress="siteScProgress"
          check-icon-class="text-[#8F36FF]"
          :is-playing="siteUiPlaying"
          :shuffle-enabled="shuffleEnabled"
          :repeat-mode="repeatMode"
          @prev="skipPrev"
          @next="skipNext"
          @toggle-play="togglePlayback"
          @seek="onPlayerSeek"
          @toggle-shuffle="toggleShuffle"
          @cycle-repeat="cycleRepeat"
          @add-to-queue="addCurrentToQueue"
        />

        <section class="glass-panel rounded-[22px] px-5 py-5 sm:px-8">
          <div
            v-if="!pageResolved"
            class="flex min-h-[200px] w-full flex-row items-start justify-start gap-5 py-4 sm:min-h-[240px] sm:gap-8"
            aria-busy="true"
            aria-label="Загрузка профиля"
          >
            <div class="size-[120px] shrink-0 animate-pulse rounded-full bg-white/10 sm:size-[200px]" />
            <div class="flex min-w-0 flex-1 flex-col items-stretch gap-3 sm:max-w-md">
              <div class="h-4 w-24 max-w-full animate-pulse rounded bg-white/10 sm:w-32" />
              <div class="h-7 w-40 max-w-full animate-pulse rounded bg-white/10 sm:h-8 sm:w-48" />
              <div class="h-4 w-full max-w-[16rem] animate-pulse rounded bg-white/10" />
            </div>
          </div>

          <div
            v-else-if="profileIdentity"
            class="flex w-full flex-row items-center justify-start gap-5 sm:gap-10"
          >
            <img
              class="aspect-square h-[120px] w-[120px] shrink-0 rounded-full object-cover shadow-2xl shadow-black/30 ring-1 ring-inset ring-white/15 sm:h-[200px] sm:w-[200px] lg:h-[220px] lg:w-[220px]"
              :src="profileIdentity.avatar"
              alt=""
            >
            <div class="min-w-0 flex-1 space-y-2 text-left sm:max-w-xl sm:space-y-3">
              <p class="text-sm font-semibold uppercase tracking-wide text-white/60">
                Профиль
              </p>
              <h1 class="font-[family-name:Montserrat,sans-serif] text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
                {{ profileIdentity.name }}
              </h1>
              <p
                v-if="profileIdentity.email"
                class="break-words text-base text-white/75 sm:text-lg"
              >
                {{ profileIdentity.email }}
              </p>
              <p class="text-sm text-white/65 sm:text-base">
                Дата регистрации: {{ profileIdentity.registeredAt }}
              </p>
            </div>
          </div>

          <section
            v-else-if="pageResolved && profileLoadError"
            class="mt-8 rounded-[22px] border border-white/14 bg-white/[0.04] px-5 py-10 text-center sm:px-8 sm:py-12"
          >
            <h2 class="text-xl font-semibold text-white sm:text-2xl">
              {{ profileLoadError === 'not_found' ? 'Пользователь не найден' : 'Не удалось загрузить профиль' }}
            </h2>
            <p class="mt-3 text-sm text-white/65 sm:text-base">
              <NuxtLink class="text-[#E9D5FF] underline-offset-2 hover:underline" to="/">
                На главную
              </NuxtLink>
            </p>
          </section>

          <div
            v-if="profileIdentity"
            class="mt-8 grid min-w-0 gap-6 sm:mt-10 lg:grid-cols-[minmax(0,300px)_1fr] lg:items-start lg:gap-8"
          >
            <aside
              class="min-h-[280px] min-w-0 rounded-[22px] border border-white/14 bg-[linear-gradient(165deg,rgb(255_255_255/0.09),rgb(255_255_255/0.03))] px-5 py-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.15)] backdrop-blur-[10px] sm:px-6 sm:py-7"
            >
              <div class="border-b border-white/10 pb-4 sm:pb-5">
                <h2 class="text-lg font-semibold tracking-tight text-white sm:text-xl">
                  Статистика
                </h2>
                <p class="mt-2 text-xs leading-relaxed text-white/60 sm:text-sm">
                  За всё время · активность за неделю ниже
                </p>
              </div>

              <ul class="divide-y divide-white/10" role="list">
                <li
                  v-for="item in profileStats.statCards"
                  :key="item.label"
                  class="flex items-center gap-3 py-3.5 first:pt-4 sm:gap-4 sm:py-4"
                >
                  <div
                    class="grid size-11 shrink-0 place-items-center rounded-xl border border-white/12 bg-white/[0.07] text-[#E9D5FF] sm:size-12 sm:rounded-2xl"
                    aria-hidden="true"
                  >
                    <AppIcon :name="item.icon" class="!h-5 !w-5 sm:!h-[22px] sm:!w-[22px]" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-xs text-white/72 sm:text-sm">{{ item.label }}</p>
                    <p class="mt-0.5 font-semibold tabular-nums text-[#943BFF] sm:text-lg">{{ item.value }}</p>
                  </div>
                </li>
              </ul>

              <div class="mt-5 border-t border-white/10 pt-5 sm:mt-6 sm:pt-6">
                <p class="text-sm font-medium text-white/85">
                  Неделя
                </p>
                <p class="mt-1 text-xs text-white/50">
                  Относительное время прослушивания
                </p>

                <div
                  class="mt-4 grid grid-cols-7 gap-1.5 sm:mt-5 sm:gap-2"
                  role="img"
                  aria-label="График прослушивания по дням недели"
                >
                  <div
                    v-for="bar in profileStats.weeklyActivity"
                    :key="bar.day"
                    class="flex min-w-0 flex-col items-center gap-2 sm:gap-2.5"
                  >
                    <div
                      class="relative mx-auto flex h-[88px] w-full max-w-[40px] flex-col justify-end overflow-hidden rounded-xl border border-white/12 bg-white/[0.05] p-1 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] sm:h-[104px] sm:max-w-[44px] sm:rounded-2xl"
                    >
                      <div
                        class="w-full min-h-[6px] rounded-md bg-gradient-to-t from-[#7c3aed] via-[#a78bfa] to-[#f5f3ff]/95 sm:rounded-lg"
                        :style="{ height: `${Math.max(8, bar.percent)}%` }"
                      />
                    </div>
                    <span class="text-[10px] font-medium tabular-nums text-white/55 sm:text-xs">{{ bar.day }}</span>
                  </div>
                </div>
              </div>
            </aside>

            <div class="min-w-0 space-y-5 sm:space-y-6">
              <section
                v-if="isOwnProfile"
                class="glass-panel rounded-[22px] px-5 py-5 sm:px-6 sm:py-6"
              >
                <div class="mb-6 flex flex-wrap items-center gap-3 sm:mb-7 sm:gap-5">
                  <button
                    type="button"
                    class="style-chip transition"
                    :class="{ 'is-active': activeProfileTab === 'preferences' }"
                    @click="activeProfileTab = 'preferences'"
                  >
                    Предпочтения
                  </button>
                  <button
                    type="button"
                    class="style-chip transition"
                    :class="{ 'is-active': activeProfileTab === 'liked' }"
                    @click="activeProfileTab = 'liked'"
                  >
                    Понравилось
                  </button>
                </div>

                <div v-show="activeProfileTab === 'preferences'">
                  <p
                    v-if="favoritesLoading"
                    class="text-sm text-white/60"
                  >
                    Загрузка…
                  </p>
                  <p
                    v-else-if="!hasFavoritePreferences"
                    class="text-sm text-white/60"
                  >
                    После добавления в избранное здесь появятся альбомы и одиночные треки. Полный список — во вкладке «Понравилось».
                  </p>
                  <div
                    v-else
                    class="grid gap-x-10 gap-y-7 md:grid-cols-2 md:gap-x-12"
                  >
                  <section
                    v-for="section in preferenceSections"
                    :key="section.title"
                  >
                    <h3 class="mb-3 text-lg font-semibold text-white sm:mb-4 sm:text-xl">
                      {{ section.title }}
                    </h3>
                    <p
                      v-if="!section.items.length"
                      class="text-sm text-white/50"
                    >
                      Пока пусто
                    </p>
                    <div
                      v-else
                      class="flex flex-wrap items-center gap-2 sm:gap-2.5"
                    >
                      <template
                        v-for="item in section.items"
                        :key="`${section.title}-${item.trackId ?? item.label}`"
                      >
                        <NuxtLink
                          v-if="item.trackId"
                          :to="`/track/${item.trackId}`"
                          class="block shrink-0 transition hover:brightness-110"
                          :title="item.label"
                        >
                          <TrackArtwork
                            :src="item.cover"
                            :alt="item.label"
                            class="h-14 w-14 sm:h-16 sm:w-16"
                            :class="section.shape"
                          />
                        </NuxtLink>
                        <TrackArtwork
                          v-else
                          :src="item.cover"
                          :alt="item.label"
                          class="h-14 w-14 sm:h-16 sm:w-16"
                          :class="section.shape"
                        />
                      </template>
                    </div>
                  </section>
                  </div>
                </div>

                <div v-show="activeProfileTab === 'liked'">
                  <p
                    v-if="favoritesLoading"
                    class="text-sm text-white/60"
                  >
                    Загрузка…
                  </p>
                  <p
                    v-else-if="!favoriteTracks.length"
                    class="text-sm text-white/60"
                  >
                    Пока нет понравившихся треков.
                  </p>
                  <div
                    v-else
                    class="grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3"
                  >
                    <NuxtLink
                      v-for="item in favoriteTracks"
                      :key="item.id"
                      :to="`/track/${item.soundcloudTrackId}`"
                      class="flex gap-3 rounded-xl border border-white/10 bg-white/[0.05] p-3.5 no-underline text-inherit transition hover:border-violet-300/25 hover:bg-white/[0.08] sm:gap-4 sm:p-4"
                    >
                      <TrackArtwork
                        :src="item.cover"
                        class="h-16 w-16 shrink-0 rounded-lg ring-1 ring-inset ring-white/20 sm:h-[72px] sm:w-[72px] sm:rounded-xl"
                        :alt="item.title"
                      />
                      <div class="min-w-0 flex-1">
                        <h3 class="truncate text-base font-semibold text-white sm:text-lg">
                          {{ item.title }}
                        </h3>
                        <p class="truncate text-sm text-white/70 sm:text-base">
                          {{ item.artist }}
                        </p>
                        <div class="mt-2 flex items-center gap-2 text-xs text-white/55 sm:mt-3">
                          <AppIcon name="heart" class="!h-4 !w-4 text-[#E879F9]" />
                          <span>В избранном</span>
                        </div>
                      </div>
                    </NuxtLink>
                  </div>
                </div>
              </section>

              <section class="glass-panel rounded-[22px] px-5 py-5 sm:px-8 sm:py-6">
                <div class="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
                  <h2 class="text-lg font-semibold text-white sm:text-xl">
                    О себе
                  </h2>
                  <p
                    v-if="isOwnProfile"
                    class="text-xs tabular-nums text-white/45"
                  >
                    {{ profileBioDraft.length }} / {{ PROFILE_BIO_MAX }}
                  </p>
                </div>
                <template v-if="isOwnProfile">
                  <textarea
                    v-model="profileBioDraft"
                    rows="5"
                    :maxlength="PROFILE_BIO_MAX"
                    placeholder="Расскажите о себе: чем занимаетесь, что любите слушать…"
                    class="w-full max-w-4xl resize-y rounded-xl border border-white/14 bg-white/[0.06] px-4 py-3.5 text-base leading-relaxed text-white/90 placeholder:text-white/40 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition focus:border-violet-300/35 focus:bg-white/[0.08] focus:ring-2 focus:ring-violet-400/20 sm:px-5 sm:py-4 sm:text-lg"
                    @keydown.meta.enter.prevent="saveProfileBio"
                    @keydown.ctrl.enter.prevent="saveProfileBio"
                  />
                  <div class="mt-4 flex flex-wrap items-center gap-3 sm:mt-5">
                    <button
                      type="button"
                      class="glass-pill inline-flex h-10 items-center justify-center px-6 text-sm font-semibold text-[#E9D5FF] transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:px-8 sm:text-base"
                      :disabled="!profileBioDirty || profileBioSaving"
                      @click="saveProfileBio"
                    >
                      {{ profileBioSaving ? 'Сохранение…' : 'Сохранить' }}
                    </button>
                    <button
                      v-if="profileBioDirty"
                      type="button"
                      class="text-sm font-medium text-white/55 transition hover:text-white/80 sm:text-base"
                      :disabled="profileBioSaving"
                      @click="() => { syncProfileBioDraft(); profileBioMessage = null }"
                    >
                      Отмена
                    </button>
                    <p
                      v-if="profileBioMessage"
                      class="text-sm"
                      :class="profileBioMessage === 'Сохранено' ? 'text-emerald-300/90' : 'text-rose-300/90'"
                    >
                      {{ profileBioMessage }}
                    </p>
                  </div>
                </template>
                <p
                  v-else-if="displayedProfileBio"
                  class="max-w-4xl whitespace-pre-wrap text-base leading-relaxed text-white/85 sm:text-lg"
                >
                  {{ displayedProfileBio }}
                </p>
                <p
                  v-else
                  class="text-sm text-white/50 sm:text-base"
                >
                  Пользователь пока ничего не написал.
                </p>
              </section>
            </div>
          </div>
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
