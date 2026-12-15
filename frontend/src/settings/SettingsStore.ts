import { normalizeSettings } from './normalizeSettings'
import type { Settings } from './types'

/** Where settings are kept. A new place (server, file, ...) = a new class. */
export interface SettingsStore {
  load(): Settings
  save(settings: Settings): void
}

/** Keeps settings in the browser. A broken or old save never breaks the app. */
export class LocalStorageSettingsStore implements SettingsStore {
  constructor(
    private readonly key = 'chess-analyzer.settings',
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {}

  load(): Settings {
    try {
      const raw = this.storage?.getItem(this.key)
      return normalizeSettings(raw ? JSON.parse(raw) : undefined)
    } catch {
      return normalizeSettings(undefined)
    }
  }

  save(settings: Settings): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(settings))
    } catch {
      // Storage full or blocked: the settings still work for this visit.
    }
  }
}
