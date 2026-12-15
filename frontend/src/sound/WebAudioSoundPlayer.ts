import type { SoundEvent, SoundPlayer } from './SoundPlayer'

/** One short tone: start offset and length in seconds, frequency in Hz. */
interface Tone {
  at: number
  length: number
  frequency: number
  type?: OscillatorType
  volume?: number
}

/** The cues are built from short synthesized tones, so no sound files are needed. */
const CUES: Record<SoundEvent, Tone[]> = {
  move: [{ at: 0, length: 0.07, frequency: 520, type: 'triangle' }],
  capture: [
    { at: 0, length: 0.09, frequency: 300, type: 'triangle', volume: 0.3 },
    { at: 0, length: 0.05, frequency: 900, type: 'square', volume: 0.06 },
  ],
  castle: [
    { at: 0, length: 0.06, frequency: 520, type: 'triangle' },
    { at: 0.09, length: 0.06, frequency: 440, type: 'triangle' },
  ],
  error: [
    { at: 0, length: 0.12, frequency: 330, type: 'sawtooth', volume: 0.07 },
    { at: 0.13, length: 0.16, frequency: 220, type: 'sawtooth', volume: 0.07 },
  ],
  success: [
    { at: 0, length: 0.12, frequency: 523, type: 'sine' },
    { at: 0.11, length: 0.12, frequency: 659, type: 'sine' },
    { at: 0.22, length: 0.22, frequency: 784, type: 'sine' },
  ],
}

type AudioContextClass = typeof AudioContext

/** Plays the cues with the Web Audio API. Does nothing where the browser has no audio. */
export class WebAudioSoundPlayer implements SoundPlayer {
  private context: AudioContext | null = null

  constructor(
    private readonly volume = 0.25,
    private readonly AudioContextClass: AudioContextClass | undefined = globalThis.AudioContext,
  ) {}

  play(event: SoundEvent): void {
    const context = this.audio()
    if (!context) return
    if (context.state === 'suspended') void context.resume()
    const now = context.currentTime
    for (const tone of CUES[event]) this.playTone(context, now, tone)
  }

  // The context is made on first use: browsers only allow audio after the user did something.
  private audio(): AudioContext | null {
    if (!this.context && this.AudioContextClass) {
      try {
        this.context = new this.AudioContextClass()
      } catch {
        return null
      }
    }
    return this.context
  }

  private playTone(context: AudioContext, now: number, tone: Tone): void {
    const start = now + tone.at
    const end = start + tone.length
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = tone.type ?? 'sine'
    oscillator.frequency.setValueAtTime(tone.frequency, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime((tone.volume ?? 0.2) * this.volume * 4, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(end + 0.02)
  }
}
