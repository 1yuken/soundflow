<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    /** 5: #, название, альбом, время, меню; 6: + доп. колонка (дата и т.п.) */
    columns?: 5 | 6
  }>(),
  { columns: 5 },
)

defineEmits<{
  backgroundClick: []
}>()

const minWidthClass = computed(() =>
  props.columns === 6
    ? 'min-w-[900px] sm:min-w-[1020px]'
    : 'min-w-[720px] sm:min-w-[760px]',
)

const gridClass = computed(() =>
  props.columns === 6 ? 'track-library-grid--6' : 'track-library-grid--5',
)
</script>

<template>
  <div
    class="no-scrollbar mt-8 overflow-x-auto sm:mt-10"
    @click="$emit('backgroundClick')"
  >
    <div :class="minWidthClass">
      <header
        class="track-library-grid track-library-grid--header"
        :class="gridClass"
      >
        <slot name="header" />
      </header>
      <slot />
    </div>
  </div>
</template>
