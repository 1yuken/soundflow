<script setup lang="ts">
useSoundflowSeo({
  title: soundflowPageTitle('Регистрация'),
  description: 'Создайте аккаунт SoundFlow: избранное, очередь, загрузки и персональные настройки плеера.',
})

const footerLinks = ['Правообладателям', 'Пользовательское соглашение', 'Правила загрузки', 'Политика конфиденциальности', 'Справка']

const { register, pickErrorMessage } = useAuth()

const displayName = ref('')
const email = ref('')
const password = ref('')
const passwordConfirm = ref('')
const agreeTerms = ref(false)
const submitting = ref(false)
const formError = ref<string | null>(null)

const passwordMismatch = computed(
  () =>
    passwordConfirm.value.length > 0 && password.value !== passwordConfirm.value,
)

async function onSubmit() {
  if (!agreeTerms.value || passwordMismatch.value)
    return
  formError.value = null
  submitting.value = true
  try {
    await register({
      email: email.value,
      password: password.value,
      displayName: displayName.value,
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
            Новый пользователь
          </p>
          <h1 class="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            Регистрация
          </h1>
          <p class="mx-auto mt-3 max-w-sm text-center text-sm leading-relaxed text-white/65 sm:text-base">
            Создайте аккаунт — сохраняйте плейлисты, загрузки и настройки звука в одном месте.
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
              <label class="mb-2 block text-sm font-medium text-white/80" for="reg-name">
                Имя или никнейм
              </label>
              <label class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14">
                <AppIcon class="shrink-0 text-white/70" name="user" />
                <input
                  id="reg-name"
                  v-model="displayName"
                  autocomplete="nickname"
                  class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45 sm:text-base"
                  maxlength="64"
                  placeholder="Как к вам обращаться"
                  type="text"
                  required
                >
              </label>
            </div>

            <div>
              <label class="mb-2 block text-sm font-medium text-white/80" for="reg-email">
                Электронная почта
              </label>
              <label class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14">
                <AppIcon class="shrink-0 text-white/70" name="user" />
                <input
                  id="reg-email"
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
              <label class="mb-2 block text-sm font-medium text-white/80" for="reg-password">
                Пароль
              </label>
              <label class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14">
                <input
                  id="reg-password"
                  v-model="password"
                  autocomplete="new-password"
                  class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45 sm:text-base"
                  minlength="8"
                  placeholder="Не менее 8 символов"
                  type="password"
                  required
                >
              </label>
            </div>

            <div>
              <label class="mb-2 block text-sm font-medium text-white/80" for="reg-password-2">
                Повтор пароля
              </label>
              <label
                class="glass-pill flex h-12 items-center gap-3 px-4 sm:h-14"
                :class="passwordMismatch ? 'ring-2 ring-red-400/40' : ''"
              >
                <input
                  id="reg-password-2"
                  v-model="passwordConfirm"
                  autocomplete="new-password"
                  class="min-w-0 flex-1 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/45 sm:text-base"
                  placeholder="Ещё раз"
                  type="password"
                  required
                >
              </label>
              <p v-if="passwordMismatch" class="mt-2 text-sm text-red-300/95">
                Пароли не совпадают
              </p>
            </div>

            <label class="flex cursor-pointer items-start gap-3 select-none">
              <input
                v-model="agreeTerms"
                class="mt-0.5 size-4 shrink-0 rounded border border-white/25 bg-white/10 accent-[#943BFF]"
                type="checkbox"
              >
              <span class="text-sm leading-snug text-white/75">
                Соглашаюсь с
                <a class="font-medium text-[#E9D5FF] underline decoration-white/25 underline-offset-2 hover:text-white" href="#">условиями</a>
                и
                <a class="font-medium text-[#E9D5FF] underline decoration-white/25 underline-offset-2 hover:text-white" href="#">политикой конфиденциальности</a>
              </span>
            </label>

            <button
              type="submit"
              class="style-chip is-active mt-2 flex w-full cursor-pointer items-center justify-center py-3.5 text-base font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 sm:text-lg"
              :disabled="passwordMismatch || !agreeTerms || submitting"
            >
              {{ submitting ? 'Создание…' : 'Создать аккаунт' }}
            </button>
          </form>

          <p class="mt-8 text-center text-sm text-white/60">
            Уже есть аккаунт?
            <NuxtLink class="font-semibold text-[#E9D5FF] underline decoration-white/25 underline-offset-4 transition hover:text-white hover:decoration-white/50" to="/login">
              Войти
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
