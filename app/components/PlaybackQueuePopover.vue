<script setup lang="ts">
import type { SoundcloudQueueTrack } from '../composables/useSoundcloudWidgetPlayback'

const queue = usePlaybackQueueStore()
const playback = usePlaybackStore()
const scDeck = useSoundcloudDeck()

function close() {
  queue.closeModal()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape')
    close()
}

function playItem(t: SoundcloudQueueTrack) {
  if (!t.permalink_url?.trim())
    return
  playback.setActiveTrack(t)
  void scDeck.ensureWidget()
    .then(() => scDeck.loadTrack(t.permalink_url, {
      autoPlay: true,
      durationMsHint: t.durationMs,
    }))
    .catch((err) => {
      console.error(err)
    })
}

const activeId = computed(() => playback.activeTrack.id)

function isCurrent(t: SoundcloudQueueTrack) {
  return activeId.value > 0 && activeId.value === t.id
}

function tracksWord(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11)
    return 'трек'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return 'трека'
  return 'треков'
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div
    class="playback-queue-popover glass-search-dropdown absolute right-0 top-full z-50 mt-1.5 flex w-[min(100vw-2rem,22rem)] flex-col overflow-hidden sm:w-[22rem]"
    role="region"
    aria-labelledby="playback-queue-title"
    @click.stop
  >
    <div class="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-2.5">
      <div>
        <h2
          id="playback-queue-title"
          class="font-[family-name:Montserrat,sans-serif] text-base font-bold tracking-tight text-white"
        >
          Очередь
        </h2>
        <p class="mt-0.5 text-xs text-white/60">
          {{ queue.count }} {{ tracksWord(queue.count) }}
        </p>
      </div>
      <button
        type="button"
        class="player-control !h-8 !w-8 shrink-0 text-white/80 hover:text-white"
        aria-label="Закрыть"
        @click="close"
      >
        <AppIcon name="search-clear" />
      </button>
    </div>

    <p
      v-if="!queue.items.length"
      class="px-3 py-8 text-center text-sm text-white/60"
    >
      Очередь пуста. Добавьте треки через «···» или кнопку в таблице.
    </p>

    <ul
      v-else
      class="max-h-[min(50vh,280px)] overflow-y-auto px-1 py-1"
      role="list"
    >
      <li
        v-for="(item, index) in queue.items"
        :key="`${item.id}-${index}`"
        class="group flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition hover:bg-white/[0.06]"
        :class="{ 'bg-violet-500/15 ring-1 ring-inset ring-violet-300/20': isCurrent(item) }"
      >
        <span class="w-5 shrink-0 text-center text-xs tabular-nums text-white/45">{{ index + 1 }}</span>
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 text-left"
          @click="playItem(item)"
        >
          <TrackArtwork
            :src="item.cover"
            class="h-9 w-9 shrink-0 rounded-md ring-1 ring-inset ring-white/15"
            :alt="item.title"
          />
          <span class="min-w-0">
            <span class="block truncate text-sm font-semibold text-white">{{ item.title }}</span>
            <span class="block truncate text-xs text-white/65">{{ item.artist }}</span>
          </span>
        </button>
        <button
          type="button"
          class="grid h-6 w-6 shrink-0 place-items-center rounded-full text-white/45 opacity-0 transition group-hover:opacity-100 hover:bg-white/10 hover:text-white/90"
          aria-label="Убрать из очереди"
          @click="queue.removeAt(index)"
        >
          <AppIcon class="!h-3.5 !w-3.5" name="search-clear" />
        </button>
      </li>
    </ul>

    <div
      v-if="queue.items.length"
      class="flex justify-end border-t border-white/10 px-3 py-2"
    >
      <button
        type="button"
        class="glass-pill inline-flex h-8 cursor-pointer items-center justify-center px-4 text-xs font-semibold text-white/85 transition hover:brightness-110"
        @click="queue.clear()"
      >
        Очистить
      </button>
    </div>
  </div>
</template>
