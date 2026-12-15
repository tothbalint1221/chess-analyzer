export type SoundEvent = 'move' | 'capture' | 'castle' | 'error' | 'success'

/** Plays short sound cues. A new sound set (real recordings, ...) = a new class. */
export interface SoundPlayer {
  play(event: SoundEvent): void
}

/** Plays nothing. Used where there is no audio, for example in tests. */
export class SilentSoundPlayer implements SoundPlayer {
  play(): void {}
}
