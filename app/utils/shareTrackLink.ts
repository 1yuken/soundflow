export function trackPagePath(trackId: number) {
  return `/track/${trackId}`
}

export function trackShareUrl(trackId: number) {
  const path = trackPagePath(trackId)
  if (import.meta.client && typeof window !== 'undefined')
    return `${window.location.origin}${path}`
  return path
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!import.meta.client)
    return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    }
    catch {
      return false
    }
  }
}

export async function copyTrackShareLink(trackId: number): Promise<boolean> {
  if (!Number.isFinite(trackId) || trackId <= 0)
    return false
  return copyTextToClipboard(trackShareUrl(trackId))
}
