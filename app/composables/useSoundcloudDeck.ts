import { useSoundcloudWidgetPlayback } from './useSoundcloudWidgetPlayback'

export type SoundcloudDeck = ReturnType<typeof useSoundcloudWidgetPlayback>

export const soundcloudDeckKey: InjectionKey<SoundcloudDeck> = Symbol('soundcloudDeck')

export function useSoundcloudDeck(): SoundcloudDeck {
  const deck = inject(soundcloudDeckKey)
  if (!deck)
    throw new Error('SoundCloud deck: добавьте iframe и provide в app.vue')
  return deck
}
