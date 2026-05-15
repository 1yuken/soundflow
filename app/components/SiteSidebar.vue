<script setup lang="ts">
import { profilePath } from '../utils/profilePath'

const route = useRoute()
const { user: authUser } = useAuth()

const profileLink = computed(() => profilePath(authUser.value?.id))

function navActive(path: string) {
  if (path === '/')
    return route.path === '/'
  return route.path === path || route.path.startsWith(`${path}/`)
}
</script>

<template>
  <aside>
    <nav
      class="glass-panel fixed left-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-5 rounded-full px-2 py-5 sm:left-8 sm:gap-6 lg:left-[max(2rem,calc((100vw-1780px)/2+40px))]"
      aria-label="Основная навигация"
    >
      <NuxtLink
        class="icon-button"
        :class="{ 'is-active': navActive('/') }"
        aria-label="Главная"
        to="/"
      >
        <AppIcon name="home" />
      </NuxtLink>
      <NuxtLink
        class="icon-button"
        :class="{ 'is-active': navActive('/favorites') }"
        aria-label="Любимое"
        to="/favorites"
      >
        <AppIcon name="heart" />
      </NuxtLink>
      <NuxtLink
        class="icon-button"
        :class="{ 'is-active': navActive('/downloads') }"
        aria-label="Загрузки"
        to="/downloads"
      >
        <AppIcon name="download" />
      </NuxtLink>
      <NuxtLink
        class="icon-button"
        :class="{ 'is-active': navActive('/profile') }"
        aria-label="Профиль"
        :to="profileLink"
      >
        <AppIcon name="user" />
      </NuxtLink>
      <NuxtLink
        v-if="authUser"
        class="icon-button"
        :class="{ 'is-active': navActive('/settings') }"
        aria-label="Настройки"
        to="/settings"
      >
        <AppIcon name="settings" />
      </NuxtLink>
    </nav>
  </aside>
</template>
