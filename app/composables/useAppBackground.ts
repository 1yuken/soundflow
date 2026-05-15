const DEFAULT_BG = '/img/bg.png'

export function useAppBackground() {
  const backgroundUrl = useState<string>('app-background-url', () => DEFAULT_BG)

  const backgroundStyle = computed(() => ({
    backgroundImage: `url('${backgroundUrl.value}')`,
  }))

  function setBackgroundUrl(url: string) {
    backgroundUrl.value = url || DEFAULT_BG
  }

  function resetBackground() {
    backgroundUrl.value = DEFAULT_BG
  }

  return {
    backgroundUrl,
    backgroundStyle,
    setBackgroundUrl,
    resetBackground,
    defaultBackgroundUrl: DEFAULT_BG,
  }
}
