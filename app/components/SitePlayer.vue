<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string
    artist: string
    time: string
    coverSrc?: string
    /** Класс цвета для галочки слева от времени */
    checkIconClass?: string
    isPlaying?: boolean
    shuffleEnabled?: boolean
    repeatMode?: number
    /** false — демо-плеер без обработчиков (например главная) */
    interactive?: boolean
    /** Показать скелетон вместо обложки и метаданных */
    loading?: boolean
    /** Доля прогресса 0–1 (например position / duration) */
    progress?: number
    /** Если задан — заголовок ведёт на страницу трека */
    trackPageId?: number
    /** Если задан — имя исполнителя ведёт на страницу артиста */
    artistPageId?: number
  }>(),
  {
    coverSrc: '',
    checkIconClass: 'text-[#38BF41]',
    isPlaying: false,
    shuffleEnabled: false,
    repeatMode: 0,
    interactive: true,
    loading: false,
    trackPageId: undefined,
    artistPageId: undefined,
  },
)

const emit = defineEmits<{
  prev: []
  next: []
  'toggle-play': []
  'toggle-shuffle': []
  'cycle-repeat': []
  seek: [ratio: number]
  'add-to-queue': []
}>()

const queue = usePlaybackQueueStore()
const queueWrapRef = ref<HTMLElement | null>(null)

const repeatLabel = computed(() => {
  switch (props.repeatMode) {
    case 1:
      return 'Повтор всего плейлиста'
    case 2:
      return 'Повтор текущего трека'
    default:
      return 'Повтор выключен'
  }
})

const repeatIconName = computed(() =>
  props.repeatMode === 2 ? 'repeat-one' : 'repeat',
)

const trackMenuOpen = ref(false)
const trackMenuWrapRef = ref<HTMLElement | null>(null)
const { shareTrack, shareMenuLabel, shareAriaLabel } = useShareTrackLinkFeedback()

const canShareTrack = computed(
  () => props.interactive && props.trackPageId != null && props.trackPageId > 0,
)

const shareButtonLabel = computed(() => {
  if (!props.trackPageId)
    return 'Поделиться — скопировать ссылку на трек'
  return shareAriaLabel(props.trackPageId)
})

function closeTrackMenu() {
  trackMenuOpen.value = false
}

function toggleTrackMenu(e: Event) {
  e.stopPropagation()
  if (!props.interactive)
    return
  trackMenuOpen.value = !trackMenuOpen.value
}

function onDocPointerDown(e: PointerEvent) {
  const target = e.target as Node
  const trackRoot = trackMenuWrapRef.value
  if (trackRoot && trackMenuOpen.value && !trackRoot.contains(target))
    closeTrackMenu()
  const queueRoot = queueWrapRef.value
  if (queueRoot && queue.modalOpen && !queueRoot.contains(target))
    queue.closeModal()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})

async function shareTrackLink() {
  if (!canShareTrack.value || props.trackPageId == null)
    return
  await shareTrack(props.trackPageId)
  closeTrackMenu()
}

function emitAddToQueue() {
  if (!props.interactive)
    return
  emit('add-to-queue')
  closeTrackMenu()
}

function toggleQueuePopover(e: Event) {
  e.stopPropagation()
  if (!props.interactive)
    return
  closeTrackMenu()
  if (queue.modalOpen)
    queue.closeModal()
  else
    queue.openModal()
}

function onPrev() {
  if (props.interactive)
    emit('prev')
}

function onNext() {
  if (props.interactive)
    emit('next')
}

function onTogglePlay() {
  if (props.interactive)
    emit('toggle-play')
}

function onToggleShuffle() {
  if (props.interactive)
    emit('toggle-shuffle')
}

function onCycleRepeat() {
  if (props.interactive)
    emit('cycle-repeat')
}

const { volume, toggleMute, isVolumeMuted } = usePlayerVolume()

const volumeIconName = computed(() =>
  isVolumeMuted.value ? 'volume-mute' : 'volume',
)

const coverForArt = computed(() => {
  const c = props.coverSrc
  if (typeof c !== 'string')
    return ''
  return c.trim()
})

const volumeFillStyle = computed(() => ({
  '--player-volume-pct': `${Math.min(100, Math.max(0, volume.value * 100))}%`,
}))

const titleLinkClass
  = 'min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap leading-none text-base font-semibold text-white hover:underline sm:text-lg'

const artistLinkClass
  = 'truncate leading-none text-base text-white/85 transition hover:text-white hover:underline sm:text-lg'

const progressRailRef = ref<HTMLElement | null>(null)
const scrubbing = ref(false)

const progressFraction = computed(() => {
  const p = props.progress
  if (typeof p !== 'number' || Number.isNaN(p))
    return 0
  return Math.min(1, Math.max(0, p))
})

const progressBarWidthPct = computed(() => Math.round(progressFraction.value * 1000) / 10)

function ratioFromClientX(clientX: number): number {
  const el = progressRailRef.value
  if (!el)
    return 0
  const rect = el.getBoundingClientRect()
  const x = clientX - rect.left
  return rect.width > 0 ? Math.min(1, Math.max(0, x / rect.width)) : 0
}

function emitSeekRatio(ratio: number) {
  if (!props.interactive)
    return
  emit('seek', ratio)
}

function onWindowPointerMove(e: PointerEvent) {
  if (!scrubbing.value)
    return
  emitSeekRatio(ratioFromClientX(e.clientX))
}

function onWindowPointerUp() {
  if (!scrubbing.value)
    return
  scrubbing.value = false
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
}

function onProgressRailPointerDown(e: PointerEvent) {
  if (!props.interactive)
    return
  e.preventDefault()
  scrubbing.value = true
  emitSeekRatio(ratioFromClientX(e.clientX))
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
})
</script>

<template>
  <section
    class="glass-panel relative z-20 flex flex-col gap-5 overflow-visible rounded-[22px] px-5 py-2 sm:px-4 lg:flex-row lg:items-center lg:gap-6 lg:px-6"
    aria-label="Плеер"
    :aria-busy="loading"
  >
    <template v-if="loading">
        <div class="relative z-0 flex flex-wrap items-center justify-center gap-3 lg:shrink-0 lg:justify-start">
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
      </div>

      <div class="relative z-10 flex min-w-0 flex-1 flex-col gap-3 overflow-visible sm:flex-row sm:items-center sm:gap-4">
        <div
          class="mx-auto h-16 w-16 shrink-0 rounded-xl skeleton-shimmer sm:mx-0 sm:h-[72px] sm:w-[72px]"
          aria-hidden="true"
        />
        <div class="relative min-w-0 flex-1 space-y-3">
          <div class="flex min-w-0 items-start gap-1">
            <div class="h-5 min-h-[1.25rem] flex-1 max-w-[min(22rem,92%)] rounded-lg skeleton-shimmer sm:h-6" />
            <div class="h-8 w-8 shrink-0 rounded-full skeleton-shimmer" />
          </div>
          <div class="flex min-w-0 items-center justify-between gap-3">
            <div class="h-4 min-w-0 w-[min(12rem,55%)] rounded skeleton-shimmer sm:h-5" />
            <div class="flex shrink-0 items-center gap-2.5">
              <div class="h-5 w-5 rounded-sm skeleton-shimmer" />
              <div class="h-4 w-14 rounded skeleton-shimmer" />
            </div>
          </div>
          <div class="skeleton-shimmer h-1 w-full rounded-full" aria-hidden="true" />
        </div>
      </div>

      <div class="relative z-0 flex flex-wrap items-center justify-center gap-3 sm:justify-end lg:shrink-0 lg:justify-end">
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="h-11 w-11 shrink-0 rounded-full skeleton-shimmer" />
        <div class="flex min-w-0 items-center gap-2">
          <div class="grid h-11 w-11 shrink-0 place-items-center rounded-full skeleton-shimmer" />
          <div class="h-1 min-w-[5rem] flex-1 rounded-full skeleton-shimmer sm:min-w-[6rem] lg:w-32 lg:min-w-0" />
        </div>
      </div>
    </template>

    <template v-else>
    <div class="relative z-0 flex flex-wrap items-center justify-center gap-3 lg:shrink-0 lg:justify-start">
      <button
        class="player-control player-control--transport"
        type="button"
        aria-label="Предыдущий трек"
        :disabled="!interactive"
        :class="{ 'cursor-not-allowed opacity-50': !interactive }"
        @click="onPrev"
      >
        <AppIcon name="skip-back" />
      </button>
      <button
        class="player-control is-play player-control--transport"
        type="button"
        :aria-label="isPlaying ? 'Пауза' : 'Воспроизвести'"
        :disabled="!interactive"
        :class="{ 'cursor-not-allowed opacity-50': !interactive }"
        @click="onTogglePlay"
      >
        <AppIcon :name="isPlaying ? 'pause' : 'play'" />
      </button>
      <button
        class="player-control player-control--transport"
        type="button"
        aria-label="Следующий трек"
        :disabled="!interactive"
        :class="{ 'cursor-not-allowed opacity-50': !interactive }"
        @click="onNext"
      >
        <AppIcon name="skip-forward" />
      </button>
      <button
        class="player-control"
        type="button"
        aria-label="Перемешать"
        :aria-pressed="shuffleEnabled"
        :disabled="!interactive"
        :class="[
          shuffleEnabled ? 'bg-white/20' : '',
          !interactive ? 'cursor-not-allowed opacity-50' : '',
        ]"
        @click="onToggleShuffle"
      >
        <AppIcon name="shuffle" />
      </button>
      <button
        class="player-control"
        type="button"
        :aria-label="repeatLabel"
        :aria-pressed="repeatMode !== 0"
        :disabled="!interactive"
        :class="[
          repeatMode === 1 ? 'bg-white/15 ring-1 ring-white/25' : '',
          repeatMode === 2 ? 'bg-white/20 ring-1 ring-white/35' : '',
          !interactive ? 'cursor-not-allowed opacity-50' : '',
        ]"
        @click="onCycleRepeat"
      >
        <AppIcon :name="repeatIconName" />
      </button>
    </div>

    <div class="relative z-10 flex min-w-0 flex-1 flex-col gap-3 overflow-visible sm:flex-row sm:items-center sm:gap-4">
      <TrackArtwork
        :src="coverForArt"
        alt=""
        class="mx-auto h-16 w-16 shrink-0 rounded-xl ring-1 ring-inset ring-white/15 sm:mx-0 sm:h-[72px] sm:w-[72px]"
      />
      <div ref="trackMenuWrapRef" class="relative min-w-0 flex-1 overflow-visible">
        <div class="inline-flex min-w-0 max-w-full items-center gap-1">
          <NuxtLink
            v-if="trackPageId != null && trackPageId > 0"
            :to="`/track/${trackPageId}`"
            class="block shrink"
            :class="titleLinkClass"
          >
            {{ title }}
          </NuxtLink>
          <span
            v-else
            class="min-w-0 overflow-hidden leading-none text-base font-semibold text-ellipsis whitespace-nowrap text-white sm:text-lg"
          >
            {{ title }}
          </span>
          <div class="relative shrink-0">
            <button
              type="button"
              class="player-control !h-7 !w-7 shrink-0 text-lg leading-none text-white/80 hover:text-white"
              aria-label="Действия с треком"
              aria-haspopup="menu"
              :aria-expanded="trackMenuOpen"
              :disabled="!interactive"
              :class="{ 'cursor-not-allowed opacity-40': !interactive }"
              @click="toggleTrackMenu"
            >
              ···
            </button>
            <div
              v-if="trackMenuOpen && interactive"
              class="glass-context-menu absolute right-0 top-full z-30 mt-1.5 min-w-[12.5rem] text-left"
              role="menu"
              aria-label="Меню трека"
              @click.stop
            >
              <button
                type="button"
                class="glass-context-menu__item"
                role="menuitem"
                :disabled="!canShareTrack"
                @click="shareTrackLink"
              >
                {{ props.trackPageId != null ? shareMenuLabel(props.trackPageId) : 'Поделиться' }}
              </button>
              <button
                type="button"
                class="glass-context-menu__item"
                role="menuitem"
                @click="emitAddToQueue"
              >
                Добавить в очередь
              </button>
            </div>
          </div>
        </div>
        <div class="flex min-w-0 items-center justify-between gap-2">
          <NuxtLink
            v-if="artistPageId != null && artistPageId > 0"
            :to="`/artist/${artistPageId}`"
            :class="artistLinkClass"
          >
            {{ artist }}
          </NuxtLink>
          <p
            v-else
            class="truncate leading-none text-base text-white/85 sm:text-lg"
          >
            {{ artist }}
          </p>
          <div class="flex shrink-0 items-center gap-2.5 text-base text-white/80 sm:text-lg">
            <!-- <AppIcon class="!h-9 !w-9 shrink-0" :class="checkIconClass" name="check" /> -->
            <span class="tabular-nums">{{ time }}</span>
          </div>
        </div>
        <button
          ref="progressRailRef"
          type="button"
          class="relative mt-1 h-2.5 w-full touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/35"
          :class="interactive ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'"
          aria-label="Прогресс воспроизведения"
          role="slider"
          :aria-valuenow="Math.round(progressFraction * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-disabled="!interactive"
          :disabled="!interactive"
          @pointerdown="onProgressRailPointerDown"
        >
          <span class="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25" />
          <span
            class="pointer-events-none absolute left-0 top-1/2 h-1 max-w-full -translate-y-1/2 rounded-full bg-white/90 shadow-sm shadow-white/15"
            :style="{ width: `${progressBarWidthPct}%` }"
          />
        </button>
      </div>
    </div>

    <div class="relative z-0 flex flex-wrap items-center justify-center gap-3 text-white sm:justify-end lg:shrink-0 lg:justify-end">
      <div ref="queueWrapRef" class="relative shrink-0">
        <button
          class="player-control"
          type="button"
          aria-label="Очередь"
          aria-haspopup="true"
          :aria-expanded="queue.modalOpen"
          :disabled="!interactive"
          :class="{ 'cursor-not-allowed opacity-50': !interactive }"
          @click="toggleQueuePopover"
        >
          <AppIcon name="list" />
        </button>
        <PlaybackQueuePopover v-if="queue.modalOpen && interactive" />
      </div>
      <button
        class="player-control"
        type="button"
        :aria-label="shareButtonLabel"
        :disabled="!canShareTrack"
        :class="{ 'cursor-not-allowed opacity-50': !canShareTrack }"
        @click="shareTrackLink"
      >
        <AppIcon name="cast" />
      </button>
      <div
        class="flex min-w-0 items-center gap-2"
        :class="{ 'cursor-not-allowed opacity-50': !interactive }"
      >
        <button
          type="button"
          class="player-control grid shrink-0 place-items-center"
          :aria-label="isVolumeMuted ? 'Включить звук' : 'Выключить звук'"
          :aria-pressed="isVolumeMuted"
          :disabled="!interactive"
          :class="{ 'cursor-not-allowed opacity-50': !interactive }"
          @click="toggleMute"
        >
          <AppIcon :name="volumeIconName" />
        </button>
        <input
          v-model.number="volume"
          class="player-volume-range min-w-[5rem] flex-1 self-center sm:min-w-[6rem] lg:w-32 lg:min-w-0"
          type="range"
          min="0"
          max="1"
          step="0.01"
          aria-label="Громкость"
          :disabled="!interactive"
          :style="volumeFillStyle"
        />
      </div>
    </div>
    </template>
  </section>
</template>
