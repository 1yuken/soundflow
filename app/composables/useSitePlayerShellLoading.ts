/**
 * Скелетон в `SitePlayer` только при первой загрузке вкладки (в т.ч. F5).
 * При навигации Nuxt между страницами остаётся `false`.
 */
export function useSitePlayerShellLoading() {
  const showInitialPlayerShell = useState('soundflow-initial-player-shell', () => true)

  function dismissInitialPlayerShell() {
    if (import.meta.client)
      showInitialPlayerShell.value = false
  }

  return { showInitialPlayerShell, dismissInitialPlayerShell }
}
