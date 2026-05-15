export const SOUNDFLOW_SITE_NAME = 'SoundFlow'

export const SOUNDFLOW_DEFAULT_DESCRIPTION
  = 'SoundFlow — музыкальный сервис: треки с SoundCloud, избранное, очередь воспроизведения и загрузка своих аудиофайлов.'

export function soundflowPageTitle(page: string) {
  return `${page} — ${SOUNDFLOW_SITE_NAME}`
}

/** title и description для страницы; поддерживает реактивные геттеры. */
export function useSoundflowSeo(options: {
  title: MaybeRefOrGetter<string>
  description: MaybeRefOrGetter<string>
}) {
  useSeoMeta({
    title: options.title,
    description: options.description,
    ogTitle: options.title,
    ogDescription: options.description,
    twitterCard: 'summary',
    twitterTitle: options.title,
    twitterDescription: options.description,
  })
}

export function useSoundflowSeoDefaults() {
  useSoundflowSeo({
    title: SOUNDFLOW_SITE_NAME,
    description: SOUNDFLOW_DEFAULT_DESCRIPTION,
  })
}
