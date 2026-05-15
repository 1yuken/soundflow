<script setup lang="ts">
export type SiteHeaderSearchHit = {
  id: number
  title: string
  artist: string
  cover: string
}

const props = defineProps<{
  /** Если передан — под инпутом показывается список совпадений (уже отфильтрованный родителем). */
  searchHits?: SiteHeaderSearchHit[]
}>()

const emit = defineEmits<{
  'select-search-hit': [id: number]
}>()

const searchQuery = defineModel<string>({ default: '' })

const { user: authUser, logout } = useAuth()
const userPrefs = useUserSettingsStore()

const headerMenuUser = computed(() => {
  const u = authUser.value
  if (!u)
    return null
  return {
    id: u.id,
    name: u.displayName,
    email: u.email,
    avatar: userPrefs.avatarDataUrl ?? '/img/profile-img.png',
  }
})

async function onHeaderLogout() {
  await logout()
  await navigateTo('/')
}

const searchRootRef = ref<HTMLElement | null>(null)
const searchWrapFocused = ref(false)

function onSearchWrapFocusIn() {
  searchWrapFocused.value = true
}

function onSearchWrapFocusOut(e: FocusEvent) {
  const next = e.relatedTarget as Node | null
  if (next && searchRootRef.value?.contains(next))
    return
  requestAnimationFrame(() => {
    if (searchRootRef.value?.contains(document.activeElement))
      return
    searchWrapFocused.value = false
  })
}

const showSearchPanel = computed(() => {
  if (!searchQuery.value.trim())
    return false
  if (props.searchHits === undefined)
    return false
  return searchWrapFocused.value
})

function onPickHit(id: number) {
  emit('select-search-hit', id)
}
</script>

<template>
  <header class="grid gap-3 xl:grid-cols-[minmax(220px,280px)_minmax(0,1fr)_auto] xl:items-center">
    <NuxtLink
      class="glass-pill flex h-12 min-h-12 w-full items-center justify-center px-6 text-xl font-semibold sm:h-14"
      to="/"
    >
      SoundFlow
    </NuxtLink>

    <div
      ref="searchRootRef"
      class="relative z-[80] min-w-0"
      @focusin="onSearchWrapFocusIn"
      @focusout="onSearchWrapFocusOut"
    >
      <label class="glass-pill flex h-12 min-h-12 w-full min-w-0 items-center gap-3 px-4 sm:h-14">
        <AppIcon class="shrink-0 text-white" name="search" />
        <input
          v-model="searchQuery"
          class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/80 sm:text-base"
          placeholder="Трек, альбом, исполнитель"
          type="search"
          autocomplete="off"
          aria-autocomplete="list"
          :aria-expanded="showSearchPanel"
          aria-controls="site-header-search-listbox"
        />
        <button
          v-show="searchQuery.length > 0"
          type="button"
          class="grid shrink-0 cursor-pointer place-items-center rounded-full p-1 text-white transition hover:bg-white/15 hover:text-white"
          aria-label="Очистить поиск"
          @click="searchQuery = ''"
        >
          <AppIcon class="!h-6 !w-6" name="search-clear" />
        </button>
      </label>

      <div
        v-show="showSearchPanel"
        id="site-header-search-listbox"
        class="glass-search-dropdown no-scrollbar absolute left-0 right-0 top-[calc(100%+0.45rem)] z-[80] max-h-[min(22rem,55vh)] overflow-y-auto"
        role="listbox"
        aria-label="Совпадения поиска"
      >
        <template v-if="(searchHits ?? []).length > 0">
          <button
            v-for="hit in (searchHits ?? [])"
            :key="hit.id"
            type="button"
            role="option"
            class="glass-search-dropdown__option"
            @mousedown.prevent="onPickHit(hit.id)"
          >
            <TrackArtwork
              :src="hit.cover"
              alt=""
              class="h-12 w-12 shrink-0 rounded-xl shadow-md ring-1 ring-inset ring-white/25"
            />
            <div class="min-w-0 flex-1 py-0.5">
              <p class="truncate font-[family-name:Montserrat,sans-serif] text-[0.9375rem] font-semibold leading-tight tracking-tight text-white">
                {{ hit.title }}
              </p>
              <p class="mt-0.5 truncate text-sm leading-snug text-white/80">
                {{ hit.artist }}
              </p>
            </div>
          </button>
        </template>
        <p v-else class="px-3 py-8 text-center text-sm font-medium text-white/65">
          Ничего не найдено
        </p>
      </div>
    </div>

    <div class="flex min-w-0 flex-shrink-0 flex-wrap items-center justify-start gap-2 sm:gap-3 xl:justify-end">
      <UserMenu
        v-if="headerMenuUser"
        class="min-w-0 max-w-full sm:max-w-[min(100%,20rem)]"
        :user="headerMenuUser"
        @logout="onHeaderLogout"
      />
      <template v-else>
        <NuxtLink
          class="glass-pill inline-flex h-11 shrink-0 items-center justify-center px-5 text-sm font-semibold transition hover:brightness-110 sm:h-14 sm:min-w-[7.5rem] sm:px-6 sm:text-base"
          to="/login"
        >
          Вход
        </NuxtLink>
        <NuxtLink
          class="glass-pill inline-flex h-11 shrink-0 items-center justify-center px-5 text-sm font-semibold text-[#E9D5FF] transition hover:brightness-110 sm:h-14 sm:min-w-[9rem] sm:px-6 sm:text-base"
          to="/register"
        >
          Регистрация
        </NuxtLink>
      </template>
    </div>
  </header>
</template>
