<script setup lang="ts">
/**
 * Обложка трека: реальное фото или фолбек (градиент UI + шум + нота).
 */
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    src?: string
    alt?: string
  }>(),
  { src: '', alt: '' },
)

const attrs = useAttrs()

const imgFailed = ref(false)

watch(() => props.src, () => {
  imgFailed.value = false
})

function onImgError() {
  imgFailed.value = true
}

const wantsImage = computed(() => {
  const s = props.src?.trim() ?? ''
  return s.length > 0
})

const showImage = computed(() => wantsImage.value && !imgFailed.value)

const noiseId = `ta-noise-${useId().replace(/:/g, '')}`
</script>

<template>
  <div
    class="track-artwork relative overflow-hidden bg-[rgb(142_162_255/0.28)]"
    v-bind="attrs"
  >
    <img
      v-if="showImage"
      :src="src"
      :alt="alt"
      class="absolute inset-0 h-full w-full object-cover"
      decoding="async"
      @error="onImgError"
    >
    <template v-else>
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          class="absolute -left-[30%] -top-[35%] h-[170%] w-[170%] rounded-full bg-gradient-to-br from-[#d8c7ff] via-[#8ea2ff] to-[#bfc9ff] blur-3xl"
        />
        <div
          class="absolute inset-0 bg-gradient-to-tr from-[#bfc9ff]/75 via-[#8ea2ff]/55 to-[#d8c7ff]/70"
        />
        <div
          class="absolute inset-0 bg-gradient-to-bl from-transparent via-white/12 to-[#8ea2ff]/35 blur-2xl"
        />
      </div>
      <svg
        class="pointer-events-none absolute inset-0 h-full w-full opacity-[0.17] mix-blend-overlay"
        aria-hidden="true"
      >
        <defs>
          <filter :id="noiseId" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.78"
              numOctaves="3"
              stitchTiles="stitch"
              result="n"
            />
            <feColorMatrix in="n" type="saturate" values="0" />
          </filter>
        </defs>
        <rect width="100%" height="100%" :filter="`url(#${noiseId})`" />
      </svg>
      <div
        class="relative flex h-full min-h-[1.5rem] w-full items-center justify-center p-[16%]"
        aria-hidden="true"
      >
        <svg
          class="max-h-[55%] max-w-[55%] text-white/92 drop-shadow-[0_1px_10px_rgb(15_24_42/0.22)]"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            fill="currentColor"
            fill-rule="evenodd"
            clip-rule="evenodd"
            d="M10,8.014l-0,12.522c-0.589,-0.341 -1.272,-0.536 -2,-0.536c-2.208,0 -4,1.792 -4,4c0,2.208 1.792,4 4,4c2.208,0 4,-1.792 4,-4c0,-0.005 -0,-11.176 -0,-11.176l13.985,-2.615l-0,7.315c-0.589,-0.341 -1.272,-0.536 -2,-0.536c-2.208,-0 -4,1.792 -4,4c-0,2.207 1.792,4 4,4c2.208,-0 4,-1.793 4,-4l-0,-15.963c-0,-0.298 -0.132,-0.58 -0.361,-0.77c-0.229,-0.19 -0.531,-0.268 -0.823,-0.213l-15.985,2.989c-0.473,0.089 -0.816,0.502 -0.816,0.983Zm-2,13.986c1.104,0 2,0.896 2,2c0,1.104 -0.896,2 -2,2c-1.104,0 -2,-0.896 -2,-2c0,-1.104 0.896,-2 2,-2Zm15.985,-3.012c1.104,-0 2,0.896 2,2c-0,1.104 -0.896,2 -2,2c-1.104,-0 -2,-0.896 -2,-2c-0,-1.104 0.896,-2 2,-2Zm2,-12.759l-0,1.945c-0,0 -13.985,2.615 -13.985,2.615c-0,0 0,-1.945 0,-1.945l13.985,-2.615Z"
          />
        </svg>
      </div>
    </template>
  </div>
</template>
