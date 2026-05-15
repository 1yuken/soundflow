export {}

/** SoundCloud Embedded Player Widget API (w.soundcloud.com/player/api.js). */
declare global {
  interface Window {
    SC?: SoundcloudSC
  }
}

interface SoundcloudSC {
  Widget: SoundcloudWidgetFactory
}

interface SoundcloudWidgetFactory {
  (iframe: HTMLIFrameElement): SoundcloudWidgetApi
  Events: {
    READY: string
    PLAY: string
    PAUSE: string
    FINISH: string
    PLAY_PROGRESS: string
    SEEK: string
  }
}

interface SoundcloudWidgetApi {
  load(url: string, opts?: { auto_play?: boolean; visual?: boolean; show_artwork?: boolean; callback?: () => void }): void
  play(): void
  pause(): void
  toggle(): void
  seekTo(ms: number): void
  getPosition(callback: (position: number) => void): void
  getDuration(callback: (duration: number) => void): void
  bind(event: string, fn: (...args: unknown[]) => void): void
  unbind(event: string): void
  setVolume(v: number): void
}
