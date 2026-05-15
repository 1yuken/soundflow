export type AuthUser = {
  id: string
  email: string
  displayName: string
  createdAt: string
}

function pickErrorMessage(e: unknown): string {
  if (e && typeof e === 'object') {
    const any = e as Record<string, unknown>
    const data = any.data as Record<string, unknown> | undefined
    if (data && typeof data.statusMessage === 'string')
      return data.statusMessage
    if (data && typeof data.message === 'string')
      return data.message
    if (typeof any.statusMessage === 'string')
      return any.statusMessage
    if (typeof any.message === 'string')
      return any.message
  }
  return 'Ошибка запроса'
}

export function useAuth() {
  const user = useState<AuthUser | null>('soundflow-auth-user', () => null)

  const fetchAuth = {
    credentials: 'include' as const,
  }

  async function refreshUser() {
    try {
      const res = await $fetch<{ user: AuthUser }>('/api/auth/me', fetchAuth)
      user.value = res.user
      void useProfileStatsStore().fetchStats()
      void useUserSettingsStore().fetchSettings()
      return res.user
    }
    catch {
      user.value = null
      useProfileStatsStore().reset()
      useFavoriteTracksStore().reset()
      useUserSettingsStore().resetLocal()
      return null
    }
  }

  async function login(body: { email: string, password: string, rememberMe?: boolean }) {
    const res = await $fetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body,
      ...fetchAuth,
    })
    user.value = res.user
    void useProfileStatsStore().fetchStats()
    void useUserSettingsStore().fetchSettings()
    return res.user
  }

  async function register(body: { email: string, password: string, displayName: string }) {
    const res = await $fetch<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body,
      ...fetchAuth,
    })
    user.value = res.user
    void useProfileStatsStore().fetchStats()
    void useUserSettingsStore().fetchSettings()
    return res.user
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST', ...fetchAuth })
    }
    finally {
      user.value = null
      useProfileStatsStore().reset()
      useFavoriteTracksStore().reset()
      useUserSettingsStore().resetLocal()
      clearNuxtData('soundflow-initial-settings')
    }
  }

  return {
    user,
    refreshUser,
    login,
    register,
    logout,
    pickErrorMessage,
  }
}
