export type AuthUserRecord = {
  id: string
  email: string
  displayName: string
  passwordHash: string
  createdAt: string
}

export type AuthUserPublic = {
  id: string
  email: string
  displayName: string
  createdAt: string
}
