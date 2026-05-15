<script setup lang="ts">
useSoundflowSeo({
  title: soundflowPageTitle('Вход'),
  description: 'Войдите в аккаунт SoundFlow, чтобы сохранять избранное, загружать треки и синхронизировать настройки.',
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { login, pickErrorMessage } = useAuth()

const email = ref('')
const password = ref('')
const rememberMe = ref(false)
const submitting = ref(false)
const formError = ref<string | null>(null)

async function onSubmit() {
  formError.value = null
  submitting.value = true
  try {
    await login({
      email: email.value,
      password: password.value,
      rememberMe: rememberMe.value,
    })
    await navigateTo('/')
  }
  catch (e) {
    formError.value = pickErrorMessage(e)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="relative flex min-h-dvh flex-col overflow-x-hidden text-white">
    <div class="relative z-10 flex min-h-dvh flex-col px-4 py-6 sm:px-10 sm:py-8">
      <header class="mx-auto flex w-full max-w-xl justify-center">
        <NuxtLink
          class="glass-pill inline-flex h-12 items-center justify-center px-8 text-xl font-semibold transition hover:brightness-110 sm:h-14 sm:px-10"
          to="/"
        >
          SoundFlow
        </NuxtLink>
      </header>

      <div class="flex flex-1 flex-col items-center justify-center py-10">
        <section class="glass-panel w-full max-w-xl rounded-[26px] px-7 py-9 sm:px-11 sm:py-11">
          <p class="mb-1 text-center text-xs font-semibold uppercase tracking-[0.2em] text-white/45">
            Аккаунт
          </p>
          <h1 class="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            Вход
          </h1>
          <p class="mx-auto mt-3 max-w-sm text-center text-sm leading-relaxed text-white/65 sm:text-base">
            Введите почту и пароль, чтобы продолжить слушать музыку в том же стиле.
          </p>

          <p
            v-if="formError"
            class="mt-6 rounded-xl border border-red-400/35 bg-red-500/15 px-4 py-3 text-center text-sm text-red-100"
            role="alert"
          >
            {{ formError }}
          </p>

          <form class="mt-9 space-y-5" @submit.prevent="onSubmit">
            <div>
              <label class="mb-2 block text-sm font-medium text-white/80" for="login-email">
                Электронная почта
              </label>
              <label class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14">
                <AppIcon class="shrink-0 text-white/70" name="user" />
                <input
                  id="login-email"
                  v-model="email"
                  autocomplete="email"
                  class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45 sm:text-base"
                  placeholder="name@example.com"
                  type="email"
                  required
                >
              </label>
            </div>

            <div>
              <label class="mb-2 block text-sm font-medium text-white/80" for="login-password">
                Пароль
              </label>
              <label class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14">
                <input
                  id="login-password"
                  v-model="password"
                  autocomplete="current-password"
                  class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45 sm:text-base"
                  placeholder="••••••••"
                  type="password"
                  required
                >
              </label>
            </div>

            <label class="flex cursor-pointer items-center gap-3 select-none">
              <input
                v-model="rememberMe"
                class="size-4 shrink-0 rounded border border-white/25 bg-white/10 accent-[#943BFF]"
                type="checkbox"
              >
              <span class="text-sm text-white/75">Запомнить меня на этом устройстве</span>
            </label>

            <button
              type="submit"
              class="style-chip is-active mt-2 flex w-full cursor-pointer items-center justify-center py-3.5 text-base font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:text-lg"
              :disabled="submitting"
            >
              {{ submitting ? 'Вход…' : 'Войти' }}
            </button>
          </form>

          <p class="mt-8 text-center text-sm text-white/60">
            Нет аккаунта?
            <NuxtLink class="font-semibold text-[#E9D5FF] underline decoration-white/25 underline-offset-4 transition hover:text-white hover:decoration-white/50" to="/register">
              Зарегистрироваться
            </NuxtLink>
          </p>
        </section>
      </div>

      <footer class="mx-auto mt-auto w-full max-w-4xl pb-6">
        <nav class="mb-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs font-medium text-white/55 sm:text-sm">
          <a v-for="link in footerLinks" :key="link" class="transition hover:text-white/85" href="#">{{ link }}</a>
        </nav>
        <p class="text-center text-xs text-white/45">
          © 2026 SoundFlow
        </p>
      </footer>
    </div>
  </main>
</template>
