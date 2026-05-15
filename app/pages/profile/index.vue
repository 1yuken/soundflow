<script setup lang="ts">
import { profilePath } from '../../utils/profilePath'

useSoundflowSeo({
  title: soundflowPageTitle('Профиль'),
  description: 'Профиль в SoundFlow: войдите или зарегистрируйтесь, чтобы открыть страницу с вашей статистикой и музыкой.',
})

const { user: authUser, refreshUser } = useAuth()

const authResolved = ref(false)

onMounted(async () => {
  if (!authUser.value)
    await refreshUser()
  authResolved.value = true
  if (authUser.value)
    await navigateTo(profilePath(authUser.value.id), { replace: true })
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']
</script>

<template>
  <main class="relative min-h-dvh overflow-x-hidden text-white">
    <div class="relative z-10 mx-auto grid w-full max-w-[1780px] grid-cols-[64px_1fr] gap-1 px-4 py-5 sm:px-8 lg:grid-cols-[78px_1fr] lg:px-10">
      <SiteSidebar />

      <section class="flex min-w-0 flex-col gap-4">
        <SiteHeader />

        <section class="glass-panel rounded-[22px] px-5 py-5 sm:px-8">
          <div
            v-if="!authResolved"
            class="flex min-h-[200px] items-center justify-center py-12"
            aria-busy="true"
            aria-label="Загрузка"
          >
            <div class="h-8 w-48 animate-pulse rounded bg-white/10" />
          </div>

          <section
            v-else
            class="rounded-[22px] border border-violet-300/25 bg-[linear-gradient(145deg,rgb(139_92_246/0.18),rgb(255_255_255/0.04))] px-5 py-8 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] backdrop-blur-md sm:px-8 sm:py-10"
          >
            <div class="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
              <div
                class="grid size-14 place-items-center rounded-2xl border border-violet-300/30 bg-violet-500/20 text-[#E9D5FF] sm:size-16"
                aria-hidden="true"
              >
                <AppIcon class="!h-7 !w-7 sm:!h-8 sm:!w-8" name="user" />
              </div>
              <div class="space-y-3">
                <h1 class="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Ваш профиль ждёт вас
                </h1>
                <p class="text-sm leading-relaxed text-white/75 sm:text-base">
                  Войдите или зарегистрируйтесь — после этого откроется страница профиля с вашим id в адресе.
                </p>
              </div>
              <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
                <NuxtLink
                  class="glass-pill inline-flex h-12 items-center justify-center px-8 text-base font-semibold transition hover:brightness-110 sm:h-14 sm:min-w-[9rem]"
                  to="/login"
                >
                  Вход
                </NuxtLink>
                <NuxtLink
                  class="glass-pill inline-flex h-12 items-center justify-center px-8 text-base font-semibold text-[#E9D5FF] transition hover:brightness-110 sm:h-14 sm:min-w-[11rem]"
                  to="/register"
                >
                  Регистрация
                </NuxtLink>
              </div>
            </div>
          </section>
        </section>

        <footer class="glass-panel rounded-[22px] px-7 py-6">
          <h2 class="mb-4 text-xl font-semibold">SoundFlow</h2>
          <nav class="mb-7 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-white/85">
            <a v-for="link in footerLinks" :key="link" href="#">{{ link }}</a>
          </nav>
          <p class="text-xs text-white/65">Сервис SoundFlow может содержать информацию, не предназначенную для несовершеннолетних.</p>
          <p class="mt-3 text-xs text-white/65">c 2026 SoundFlow team</p>
        </footer>
      </section>
    </div>
  </main>
</template>
