<script setup lang="ts">
import { profilePath } from '../utils/profilePath'

const props = defineProps<{
  user: {
    id: string
    name: string
    email: string
    avatar: string
  }
}>()

const emit = defineEmits<{
  logout: []
}>()

const isOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)

const links = computed(() => [
  { label: 'Профиль', to: profilePath(props.user.id) },
  { label: 'Мне нравится', to: '/favorites' },
  { label: 'Загруженное', to: '/downloads' },
  { label: 'Настройки', to: '/settings' },
])

function closeMenu() {
  isOpen.value = false
}

function onDocumentClick(event: MouseEvent) {
  if (!isOpen.value || !menuRef.value) return
  if (!menuRef.value.contains(event.target as Node)) {
    closeMenu()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeMenu()
  }
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="menuRef" class="relative">
    <button
      class="glass-pill flex h-12 w-full items-center justify-between gap-3 px-4 text-left sm:h-14"
      type="button"
      :aria-expanded="isOpen"
      aria-haspopup="menu"
      @click.stop="isOpen = !isOpen"
    >
      <img class="h-9 w-9 rounded-full object-cover" :src="user.avatar" alt="">
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-semibold sm:text-base">{{ user.name }}</span>
        <span class="block truncate text-xs text-white/75">{{ user.email }}</span>
      </span>
      <AppIcon class="shrink-0 text-white/90 transition" :class="{ 'rotate-180': isOpen }" name="chevron-down" />
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="-translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="-translate-y-2 opacity-0"
    >
      <div
        v-if="isOpen"
        class="glass-panel absolute right-0 top-[calc(100%+10px)] z-30 w-full min-w-[260px] rounded-3xl p-3"
        role="menu"
      >
        <div class="mb-2 flex items-center gap-3 rounded-2xl bg-white/10 p-3">
          <img class="h-12 w-12 rounded-full object-cover" :src="user.avatar" alt="">
          <div class="min-w-0">
            <p class="truncate font-semibold">{{ user.name }}</p>
            <p class="truncate text-sm text-white/70">{{ user.email }}</p>
          </div>
        </div>

        <NuxtLink
          v-for="link in links"
          :key="link.to"
          class="block rounded-2xl px-4 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/12 hover:text-white"
          role="menuitem"
          :to="link.to"
          @click="closeMenu"
        >
          {{ link.label }}
        </NuxtLink>

        <button
          class="mt-2 w-full rounded-2xl px-4 py-3 text-left text-sm font-semibold text-white/60 transition hover:bg-white/12 hover:text-white"
          type="button"
          role="menuitem"
          @click="closeMenu(); emit('logout')"
        >
          Выйти
        </button>
      </div>
    </Transition>
  </div>
</template>
