import { normalizeSettings } from './normalizeSettings'
import type { Settings } from './types'

/** Where settings are kept. A new place (server, file, ...) = a new class. */
export interface SettingsStore {
  load(): Settings
  loadPending?(): string[]
  save(settings: Settings, pending?: string[]): void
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

  loadPending(): string[] {
    try {
      const pending = JSON.parse(this.storage?.getItem(this.key) ?? '{}').pending
      return Array.isArray(pending) ? pending.filter(key => typeof key === 'string') : []
    } catch {
      return []
    }
  }

  save(settings: Settings, pending?: string[]): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ ...settings, pending }))
    } catch {
      // Storage full or blocked: the settings still work for this visit.
    }
  }
}
