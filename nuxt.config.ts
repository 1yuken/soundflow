// https://nuxt.com/docs/api/nuxt-config
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['./app/assets/css/main.css'],

  runtimeConfig: {
    /** https://soundcloud.com/you/apps — оба ключа для OAuth (поиск/resolve). */
    soundcloudClientId: '',
    soundcloudClientSecret: '',
    /** Подпись сессии (cookie). В проде задайте в .env AUTH_SESSION_SECRET (≥32 символов). */
    authSessionSecret: '',
    /** PostgreSQL, например postgresql://user:pass@host:5432/db. В dev без значения — localhost + docker-compose. */
    databaseUrl: '',
  },

  vite: {
    plugins: [
      tailwindcss(),
    ],
  },

  modules: ['@pinia/nuxt'],
})
