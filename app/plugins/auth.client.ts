export default defineNuxtPlugin(async () => {
  const { refreshUser } = useAuth()
  await refreshUser()
})
