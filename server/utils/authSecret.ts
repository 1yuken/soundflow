export function getAuthSessionSecret(): string {
  const config = useRuntimeConfig()
  const fromConfig = typeof config.authSessionSecret === 'string' ? config.authSessionSecret.trim() : ''
  const fromEnv = (process.env.AUTH_SESSION_SECRET ?? '').trim()
  const secret = fromConfig || fromEnv
  if (secret.length >= 32)
    return secret
  if (import.meta.dev)
    return 'soundflow-dev-session-secret-min-32-chars!'
  throw createError({
    statusCode: 503,
    statusMessage: 'Задайте AUTH_SESSION_SECRET в окружении (не короче 32 символов).',
  })
}
