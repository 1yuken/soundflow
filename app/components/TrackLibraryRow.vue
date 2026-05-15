<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    columns?: 5 | 6
    index: number
    active?: boolean
    playIcon?: 'play' | 'pause'
    title: string
    artist: string
    coverSrc?: string
    showArtwork?: boolean
  }>(),
  {
    columns: 5,
    active: false,
    playIcon: 'play',
    coverSrc: '',
    showArtwork: true,
  },
)

const emit = defineEmits<{
  click: []
  playClick: []
}>()

const gridClass = computed(() =>
  props.columns === 6 ? 'track-library-grid--6' : 'track-library-grid--5',
)

const rowClass = computed(() => [
  'track-library-grid',
  'track-library-row',
  'group',
  gridClass.value,
  props.active && 'track-library-row--active',
])
</script>

<template>
  <div
    role="button"
    tabindex="0"
    :class="rowClass"
    @click="emit('click')"
    @keydown.enter.prevent="emit('click')"
  >
    <div class="track-library-row__index">
      <div class="relative size-9 shrink-0">
        <span class="track-library-row__index-num">{{ index }}</span>
        <button
          type="button"
          class="track-library-row__play"
          :aria-label="playIcon === 'pause' ? 'Пауза' : 'Воспроизвести'"
          @click.stop="emit('playClick')"
        >
          <AppIcon
            class="!h-5 !w-5 text-white"
            :class="playIcon === 'pause' ? '' : 'translate-x-px'"
            :name="playIcon"
          />
        </button>
      </div>
    </div>

    <div class="track-library-row__title">
      <TrackArtwork
        v-if="showArtwork"
        :src="coverSrc"
        class="track-library-row__art"
        alt=""
      />
      <div class="min-w-0">
        <h2 class="track-library-row__title-text">
          {{ title }}
        </h2>
        <p class="track-library-row__artist">
          {{ artist }}
        </p>
      </div>
    </div>

    <slot />
  </div>
</template>
