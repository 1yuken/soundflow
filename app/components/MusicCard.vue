<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string
    artist: string
    coverSrc?: string
    /** Если задан — клик по карточке / play ведёт в очередь SoundCloud */
    trackId?: number
    activeTrackId?: number
    deckPlaying?: boolean
  }>(),
  { coverSrc: '', deckPlaying: false },
)

const emit = defineEmits<{
  play: [id: number]
  pause: []
}>()

const mockPlaying = ref(false)

const looksLive = computed(() => {
  if (props.trackId != null)
    return props.activeTrackId === props.trackId && props.deckPlaying
  return mockPlaying.value
})

function onCardClick() {
  if (props.trackId == null)
    return
  void navigateTo(`/track/${props.trackId}`)
}

function onPlayClick(e: MouseEvent) {
  if (props.trackId != null) {
    e.stopPropagation()
    if (looksLive.value)
      emit('pause')
    else
      emit('play', props.trackId)
  }
  else {
    mockPlaying.value = !mockPlaying.value
  }
}

const art = computed(() => props.coverSrc?.trim() ?? '')
</script>

<template>
  <article
    class="home-card-slot group relative aspect-square overflow-hidden rounded-[20px] bg-black/25 shadow-xl"
    :class="trackId != null ? 'cursor-pointer' : ''"
    :role="trackId != null ? 'link' : undefined"
    :tabindex="trackId != null ? 0 : undefined"
    @click="onCardClick"
    @keydown.enter.prevent="onCardClick"
  >
    <div class="absolute inset-0 overflow-hidden rounded-[20px] opacity-75 transition duration-300 group-hover:scale-105">
      <TrackArtwork :src="art" alt="" class="h-full w-full" />
    </div>
    <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
    <div class="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
      <div class="min-w-0">
        <h3 class="truncate text-base font-semibold sm:text-lg">
          {{ title }}
        </h3>
        <p class="truncate text-sm text-white/90 sm:text-base">{{ artist }}</p>
      </div>
      <button
        type="button"
        class="icon-button shrink-0 backdrop-blur-sm"
        :class="looksLive ? 'bg-white/40 ring-1 ring-white/45' : 'bg-white/25'"
        :aria-label="looksLive ? 'Пауза' : 'Воспроизвести'"
        :aria-pressed="looksLive"
        @click="onPlayClick"
      >
        <AppIcon
          class="!h-5 !w-5"
          :class="looksLive ? '' : 'translate-x-0.5'"
          :name="looksLive ? 'pause' : 'play'"
        />
      </button>
    </div>
  </article>
</template>
