import { useCallback, useMemo } from 'react'
import type { SoundEvent, SoundPlayer } from './SoundPlayer'
import { WebAudioSoundPlayer } from './WebAudioSoundPlayer'

/** Returns play(event), which stays silent while sound is turned off in the settings. */
export function useSound(enabled: boolean, player?: SoundPlayer): (event: SoundEvent) => void {
  const active = useMemo(() => player ?? new WebAudioSoundPlayer(), [player])
  return useCallback((event: SoundEvent) => {
    if (enabled) active.play(event)
  }, [enabled, active])
}
