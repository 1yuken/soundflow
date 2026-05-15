const METADATA_TIMEOUT_MS = 12_000

/** Длительность локального файла в мс (для отправки на сервер при загрузке). */
export function readAudioFileDurationMs(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const a = new Audio()
    a.preload = 'metadata'
    let settled = false
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    const done = (ms: number) => {
      if (settled)
        return
      settled = true
      if (timeoutId !== undefined)
        clearTimeout(timeoutId)
      URL.revokeObjectURL(url)
      a.removeAttribute('src')
      a.load()
      resolve(ms)
    }
    a.addEventListener('loadedmetadata', () => {
      const sec = a.duration
      done(Number.isFinite(sec) ? Math.round(sec * 1000) : 0)
    })
    a.addEventListener('error', () => done(0))
    timeoutId = setTimeout(() => done(0), METADATA_TIMEOUT_MS)
    a.src = url
  })
}
