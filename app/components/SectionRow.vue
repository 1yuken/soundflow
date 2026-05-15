<script setup lang="ts">
export type SectionRowItem = {
  title: string
  artist: string
  id?: number
  coverSrc?: string
}

const props = withDefaults(
  defineProps<{
    title: string
    items: SectionRowItem[]
    activeTrackId?: number
    deckPlaying?: boolean
    /** Сколько карточек видно до «Показать все» */
    initialCount?: number
  }>(),
  { initialCount: 5 },
)

const emit = defineEmits<{ play: [id: number], pause: [] }>()

const expanded = ref(false)

const hasMore = computed(() => props.items.length > props.initialCount)

const visibleItems = computed(() =>
  expanded.value || !hasMore.value
    ? props.items
    : props.items.slice(0, props.initialCount),
)
</script>

<template>
  <section>
    <div class="mb-6 flex items-center justify-between gap-6">
      <h2 class="text-xl font-semibold sm:text-2xl">
        {{ title }}
      </h2>
      <button
        v-if="hasMore"
        class="shrink-0 text-sm font-medium text-white/75 transition hover:text-white sm:text-base"
        type="button"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Скрыть' : 'Показать все' }}
      </button>
    </div>

    <div
      class="home-cards-row no-scrollbar"
      :class="expanded ? 'home-cards-row--grid' : 'home-cards-row--scroll'"
    >
      <MusicCard
        v-for="item in visibleItems"
        :key="item.id != null ? `${title}-${item.id}` : `${title}-${item.title}-${item.artist}`"
        :artist="item.artist"
        :title="item.title"
        :cover-src="item.coverSrc"
        :track-id="item.id"
        :active-track-id="activeTrackId"
        :deck-playing="deckPlaying"
        @play="emit('play', $event)"
        @pause="emit('pause')"
      />
    </div>
  </section>
</template>
