<template>
  <div class="space-y-9" aria-busy="true" aria-label="Загрузка">
    <div class="mb-7 flex flex-wrap items-center gap-5 sm:gap-12">
      <div v-for="i in 3" :key="`tab-${i}`" class="h-9 w-28 rounded-lg skeleton-shimmer" />
    </div>

    <div v-for="block in 3" :key="`row-${block}`" class="space-y-4">
      <div class="h-7 w-56 max-w-[70%] rounded-lg skeleton-shimmer" />
      <div class="no-scrollbar flex gap-5 overflow-hidden pb-2">
        <div
          v-for="j in 6"
          :key="`sq-${block}-${j}`"
          class="aspect-square min-w-[clamp(196px,16vw,284px)] shrink-0 rounded-[20px] skeleton-shimmer"
        />
      </div>
    </div>

    <div class="space-y-4">
      <div class="h-7 w-40 rounded-lg skeleton-shimmer" />
      <div class="mb-4 flex gap-8 overflow-x-auto pb-1">
        <div v-for="k in 4" :key="`chip-${k}`" class="h-6 w-24 shrink-0 rounded skeleton-shimmer" />
      </div>
      <div class="no-scrollbar flex gap-5 overflow-hidden pb-2">
        <div
          v-for="j in 6"
          :key="`style-${j}`"
          class="aspect-square min-w-[clamp(196px,16vw,284px)] shrink-0 rounded-[20px] skeleton-shimmer"
        />
      </div>
    </div>

    <section class="grid gap-6 md:grid-cols-[1fr_1fr] xl:grid-cols-[1fr_1fr_1fr]">
      <div class="mb-2 flex items-center gap-5 md:col-span-2 xl:col-span-3">
        <div class="h-16 w-16 shrink-0 rounded-xl skeleton-shimmer" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="h-7 w-48 max-w-full rounded-lg skeleton-shimmer" />
          <div class="h-4 w-64 max-w-full rounded skeleton-shimmer" />
        </div>
      </div>
      <div v-for="r in 6" :key="`prem-${r}`" class="flex items-center gap-4">
        <div class="h-14 w-14 shrink-0 rounded-lg skeleton-shimmer" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="h-5 max-w-[14rem] rounded skeleton-shimmer" />
          <div class="h-4 max-w-[10rem] rounded skeleton-shimmer" />
        </div>
        <div class="h-4 w-10 shrink-0 rounded skeleton-shimmer" />
      </div>
    </section>

    <div class="space-y-4">
      <div class="mb-6 flex items-center justify-between gap-6">
        <div class="h-7 w-36 rounded-lg skeleton-shimmer" />
        <div class="h-5 w-24 shrink-0 rounded skeleton-shimmer" />
      </div>
      <div class="no-scrollbar flex gap-6 overflow-hidden pb-2">
        <div v-for="a in 5" :key="`art-${a}`" class="relative min-w-[220px] shrink-0 pt-2">
          <div class="mx-auto h-36 w-36 rounded-full skeleton-shimmer" />
          <div class="-mt-8 h-14 w-full rounded-xl skeleton-shimmer" />
        </div>
      </div>
    </div>

    <div class="space-y-4">
      <div class="h-7 w-64 max-w-[80%] rounded-lg skeleton-shimmer" />
      <div class="no-scrollbar flex gap-5 overflow-hidden pb-2">
        <div
          v-for="j in 6"
          :key="`expl-${j}`"
          class="aspect-square min-w-[clamp(196px,16vw,284px)] shrink-0 rounded-[20px] skeleton-shimmer"
        />
      </div>
    </div>
  </div>
</template>
