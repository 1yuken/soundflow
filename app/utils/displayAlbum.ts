const DEFAULT_ALBUM_LABEL = 'Soundflow'

/** Подпись альбома в таблицах; legacy «SoundCloud» → Soundflow. */
export function displayAlbumLabel(album: string | null | undefined): string {
  const t = (album ?? '').trim()
  if (!t || t.toLowerCase() === 'soundcloud')
    return DEFAULT_ALBUM_LABEL
  return t
}

export { DEFAULT_ALBUM_LABEL }
