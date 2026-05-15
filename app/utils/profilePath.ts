/** Ссылка на страницу профиля; без id — `/profile` (редирект на свой). */
export function profilePath(userId?: string | null) {
  const id = userId?.trim()
  return id ? `/profile/${id}` : '/profile'
}
