<script setup lang="ts">
const { addCurrentToQueue } = useSitePlayerQueueEvents()
import type { UserSettingsDto } from '#shared/userSettings'
import { fileToDataUrl } from '../utils/fileToDataUrl'

definePageMeta({ middleware: 'auth' })

useSoundflowSeo({
  title: soundflowPageTitle('Настройки'),
  description:
    'Настройки аккаунта SoundFlow: фон приложения, громкость плеера, профиль и параметры воспроизведения.',
})

const { user: authUser, refreshUser } = useAuth()
const userPrefs = useUserSettingsStore()
const { volume } = usePlayerVolume()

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

const soundModes = ['Превосходный', 'Оптимальный', 'Экономичный'] as const

const avatarInput = ref<HTMLInputElement | null>(null)
const backgroundInput = ref<HTMLInputElement | null>(null)
/** Локальный предпросмотр до «Сохранить» */
const avatarPreviewObjectUrl = ref<string | null>(null)
const backgroundPreviewObjectUrl = ref<string | null>(null)
const pendingAvatarFile = ref<File | null>(null)
const pendingBackgroundFile = ref<File | null>(null)

/** null — ещё не подтянули аватар с сервера (не показываем устаревший URL из Pinia payload). */
const settingsAvatarSrc = ref<string | null>(null)
/** После refresh: кнопка «Сохранить» не блокируется из‑за кратковременного null в useState. */
const authGate = ref<'pending' | 'in' | 'out'>('pending')

const displayAvatar = computed(() => {
  if (avatarPreviewObjectUrl.value)
    return avatarPreviewObjectUrl.value
  if (settingsAvatarSrc.value === null)
    return null
  return settingsAvatarSrc.value
})

const displayBackgroundPreview = computed(
  () => backgroundPreviewObjectUrl.value ?? userPrefs.backgroundDataUrl ?? null,
)

const volumePercent = computed({
  get: () => Math.round(volume.value * 100),
  set: (p: number) => {
    const n = typeof p === 'string' ? Number.parseInt(String(p), 10) : p
    volume.value = Math.min(1, Math.max(0, (Number.isFinite(n) ? n : 0) / 100))
  },
})

const saveMessage = ref<string | null>(null)
const saveError = ref<string | null>(null)

onMounted(async () => {
  if (!authUser.value)
    await refreshUser()
  if (authUser.value) {
    const ok = await userPrefs.fetchSettings()
    settingsAvatarSrc.value = (ok ? userPrefs.avatarDataUrl : null) ?? '/img/profile-img.png'
  }
  else {
    settingsAvatarSrc.value = '/img/profile-img.png'
  }
  authGate.value = authUser.value ? 'in' : 'out'
})

watch(
  () => userPrefs.avatarDataUrl,
  (url) => {
    if (settingsAvatarSrc.value === null || avatarPreviewObjectUrl.value)
      return
    settingsAvatarSrc.value = url ?? '/img/profile-img.png'
  },
)

function openAvatarPicker() {
  avatarInput.value?.click()
}

function openBackgroundPicker() {
  backgroundInput.value?.click()
}

function onAvatarFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) {
    input.value = ''
    return
  }
  if (avatarPreviewObjectUrl.value)
    URL.revokeObjectURL(avatarPreviewObjectUrl.value)
  pendingAvatarFile.value = file
  avatarPreviewObjectUrl.value = URL.createObjectURL(file)
  input.value = ''
}

function onBackgroundFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) {
    input.value = ''
    return
  }
  if (backgroundPreviewObjectUrl.value)
    URL.revokeObjectURL(backgroundPreviewObjectUrl.value)
  pendingBackgroundFile.value = file
  backgroundPreviewObjectUrl.value = URL.createObjectURL(file)
  input.value = ''
}

async function saveAll() {
  if (!authUser.value) {
    saveError.value = 'Войдите в аккаунт, чтобы сохранить настройки'
    return
  }
  saveMessage.value = null
  saveError.value = null
  try {
    const patch: Partial<UserSettingsDto> = {
      soundMode: userPrefs.soundMode,
      volume: volume.value,
    }
    if (pendingAvatarFile.value)
      patch.avatarDataUrl = await fileToDataUrl(pendingAvatarFile.value)
    if (pendingBackgroundFile.value)
      patch.backgroundDataUrl = await fileToDataUrl(pendingBackgroundFile.value)

    const ok = await userPrefs.savePartial(patch)
    if (!ok) {
      saveError.value = userPrefs.error ?? 'Ошибка сохранения'
      return
    }
    if (avatarPreviewObjectUrl.value) {
      URL.revokeObjectURL(avatarPreviewObjectUrl.value)
      avatarPreviewObjectUrl.value = null
    }
    pendingAvatarFile.value = null
    if (backgroundPreviewObjectUrl.value) {
      URL.revokeObjectURL(backgroundPreviewObjectUrl.value)
      backgroundPreviewObjectUrl.value = null
    }
    pendingBackgroundFile.value = null
    saveMessage.value = 'Сохранено'
  }
  catch (e) {
    saveError.value = e instanceof Error ? e.message : 'Ошибка сохранения'
  }
}

function clearAvatar() {
  if (avatarPreviewObjectUrl.value)
    URL.revokeObjectURL(avatarPreviewObjectUrl.value)
  avatarPreviewObjectUrl.value = null
  pendingAvatarFile.value = null
}

function clearBackgroundPreview() {
  if (backgroundPreviewObjectUrl.value)
    URL.revokeObjectURL(backgroundPreviewObjectUrl.value)
  backgroundPreviewObjectUrl.value = null
  pendingBackgroundFile.value = null
}

async function resetBackgroundToDefault() {
  if (!authUser.value) {
    saveError.value = 'Войдите в аккаунт'
    return
  }
  clearBackgroundPreview()
  const ok = await userPrefs.savePartial({ backgroundDataUrl: null })
  if (ok)
    saveMessage.value = 'Фон сброшен'
  else
    saveError.value = userPrefs.error ?? 'Не удалось сбросить фон'
}

onBeforeUnmount(() => {
  if (avatarPreviewObjectUrl.value)
    URL.revokeObjectURL(avatarPreviewObjectUrl.value)
  if (backgroundPreviewObjectUrl.value)
    URL.revokeObjectURL(backgroundPreviewObjectUrl.value)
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
          <div class="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
            <p class="text-sm font-semibold uppercase tracking-wide text-white/60">
              Настройки
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <NuxtLink
                v-if="authGate === 'out'"
                class="glass-pill px-5 py-2 text-sm font-semibold text-[#E9D5FF] transition hover:brightness-110"
                to="/login"
              >
                Войти для сохранения
              </NuxtLink>
              <button
                type="button"
                class="style-chip is-active px-6 py-2.5 text-sm font-semibold disabled:opacity-50"
                :disabled="userPrefs.saving || authGate === 'out'"
                @click="saveAll"
              >
                {{ userPrefs.saving ? 'Сохранение…' : 'Сохранить' }}
              </button>
            </div>
          </div>

          <p v-if="saveMessage" class="mb-4 text-sm font-medium text-emerald-300/95">
            {{ saveMessage }}
          </p>
          <p v-if="saveError || userPrefs.error" class="mb-4 text-sm font-medium text-red-200">
            {{ saveError ?? userPrefs.error }}
          </p>

          <div class="grid gap-8 border-b border-white/10 pb-8 sm:gap-10 sm:pb-10 lg:grid-cols-[minmax(0,280px)_1fr] lg:items-start">
            <img
              v-if="displayAvatar"
              :key="displayAvatar"
              class="mx-auto aspect-square w-full max-w-[min(100%,280px)] rounded-full object-cover shadow-2xl shadow-black/30 ring-1 ring-inset ring-white/15 sm:max-w-[300px] lg:mx-0"
              :src="displayAvatar"
              alt=""
            >
            <div
              v-else
              class="mx-auto aspect-square w-full max-w-[min(100%,280px)] animate-pulse rounded-full bg-white/10 shadow-2xl shadow-black/20 ring-1 ring-inset ring-white/15 sm:max-w-[300px] lg:mx-0"
              aria-hidden="true"
            />

            <div class="min-w-0 space-y-4 sm:space-y-5">
              <div class="space-y-2 sm:space-y-3">
                <h2 class="text-lg font-semibold text-white sm:text-xl">
                  Аватар
                </h2>
                <p class="text-base leading-snug text-white/75 sm:text-lg">
                  PNG или JPEG до ~900 КБ. Сохраняется в аккаунте и показывается в шапке и профиле.
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-3 sm:gap-4">
                <input
                  ref="avatarInput"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  class="sr-only"
                  tabindex="-1"
                  @change="onAvatarFile"
                >
                <button
                  type="button"
                  class="glass-pill inline-flex h-12 cursor-pointer items-center gap-2 px-7 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:px-8"
                  @click="openAvatarPicker"
                >
                  <AppIcon class="!h-6 !w-6" name="image" />
                  <span>Выберите изображение</span>
                </button>
                <button
                  v-if="pendingAvatarFile || avatarPreviewObjectUrl"
                  type="button"
                  class="glass-pill h-12 px-5 text-sm font-semibold text-white/80 sm:h-14"
                  @click="clearAvatar"
                >
                  Отменить выбор
                </button>
              </div>
            </div>
          </div>

          <div class="space-y-4 border-b border-white/10 py-8 sm:space-y-5 sm:py-10">
            <div class="space-y-2 sm:space-y-3">
              <h2 class="text-lg font-semibold text-white sm:text-xl">
                Фон приложения
              </h2>
              <p class="text-base leading-snug text-white/75 sm:text-lg">
                Фон за панелями. Предпросмотр ниже; после «Сохранить» применяется на всех страницах.
              </p>
            </div>
            <div
              v-if="displayBackgroundPreview"
              class="mb-4 aspect-[21/9] max-h-40 w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-black/30 bg-cover bg-center ring-1 ring-inset ring-white/10"
              :style="{ backgroundImage: `url('${displayBackgroundPreview}')` }"
              role="img"
              aria-label="Предпросмотр фона"
            />
            <div class="flex flex-wrap items-center gap-3 sm:gap-4">
              <input
                ref="backgroundInput"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                class="sr-only"
                tabindex="-1"
                @change="onBackgroundFile"
              >
              <button
                type="button"
                class="glass-pill inline-flex h-12 cursor-pointer items-center gap-2 px-7 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:px-8"
                @click="openBackgroundPicker"
              >
                <AppIcon class="!h-6 !w-6" name="image" />
                <span>Выберите изображение</span>
              </button>
              <button
                v-if="pendingBackgroundFile || backgroundPreviewObjectUrl"
                type="button"
                class="glass-pill h-12 px-5 text-sm font-semibold text-white/80 sm:h-14"
                @click="clearBackgroundPreview"
              >
                Отменить выбор
              </button>
              <button
                type="button"
                class="glass-pill h-12 px-5 text-sm font-semibold text-white/80 sm:h-14"
                :disabled="authGate === 'out' || userPrefs.saving"
                @click="resetBackgroundToDefault"
              >
                Стандартный фон
              </button>
            </div>
          </div>

          <div class="space-y-6 border-b border-white/10 py-8 sm:space-y-8 sm:py-10">
            <div class="max-w-2xl space-y-2 sm:space-y-3">
              <h2 class="text-lg font-semibold text-white sm:text-xl">
                Громкость
              </h2>
              <p class="text-base leading-snug text-white/75 sm:text-lg">
                Общая громкость плеера (0–100%). Сохраняется вместе с остальными настройками.
              </p>
            </div>
            <label class="flex max-w-md flex-col gap-3">
              <span class="text-sm font-medium text-white/70">{{ volumePercent }}%</span>
              <input
                v-model.number="volumePercent"
                class="h-2 w-full cursor-pointer accent-[#943BFF]"
                type="range"
                min="0"
                max="100"
                step="1"
              >
            </label>
          </div>

          <div class="pt-8 sm:pt-10">
            <div class="mb-5 max-w-2xl space-y-2 sm:mb-6 sm:space-y-3">
              <h2 class="text-lg font-semibold text-white sm:text-xl">
                Качество звука
              </h2>
              <p class="text-base leading-snug text-white/75 sm:text-lg">
                Режим сохраняется в аккаунте (для будущего выбора битрейта потока).
              </p>
            </div>
            <div class="flex flex-wrap gap-3 sm:gap-4">
              <button
                v-for="(mode, index) in soundModes"
                :key="mode"
                type="button"
                class="style-chip min-w-[10.5rem] flex-1 px-5 py-2 text-sm font-semibold transition sm:min-w-[11rem] sm:px-6 sm:py-2.5 sm:text-base"
                :class="{ 'is-active': userPrefs.soundMode === index }"
                :aria-pressed="userPrefs.soundMode === index"
                @click="userPrefs.soundMode = index"
              >
                {{ mode }}
              </button>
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
