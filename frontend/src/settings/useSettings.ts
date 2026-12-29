import { useCallback, useEffect, useState } from 'react'
import { applySettings, watchSystemTheme } from './applySettings'
import { normalizeSettings } from './normalizeSettings'
import type { SettingsStore } from './SettingsStore'
import { DEFAULT_SETTINGS, type Settings } from './types'

// Only leaf keys from normalized settings can be sent, even after a broken local save.
function changes(settings: Settings, previous: Settings, pending: string[] = []) {
  const keys = new Set(pending)
  function fields<T extends object>(before: T, after: T, prefix = '') {
    return Object.fromEntries(Object.entries(after).filter(([key, value]) => {
      if (value !== before[key as keyof T]) keys.add(prefix + key)
      return keys.has(prefix + key)
    }))
  }
  const { engine, shortcuts, ...top } = settings
  const patch = fields(previous, top)
  const enginePatch = fields(previous.engine, engine, 'engine.')
  const shortcutPatch = fields(previous.shortcuts, shortcuts, 'shortcuts.')
  if (Object.keys(enginePatch).length) patch.engine = enginePatch
  if (Object.keys(shortcutPatch).length) patch.shortcuts = shortcutPatch
  return { settings, pending: [...keys], patch }
}

function merge(base: Settings, patch: Record<string, unknown>) {
  return normalizeSettings({
    ...base, ...patch,
    engine: { ...base.engine, ...patch.engine as object },
    shortcuts: { ...base.shortcuts, ...patch.shortcuts as object },
  })
}

export function useSettings(store: SettingsStore) {
  const [state, setState] = useState(() => {
    const local = store.load()
    return changes(local, local, store.loadPending?.())
  })
  const { settings, pending, patch } = state

  useEffect(() => {
    store.save(settings, pending)
    applySettings(settings)
    if (settings.theme !== 'system') return
    return watchSystemTheme(() => applySettings(settings))
  }, [store, settings, pending])

  const update = useCallback((edit: Partial<Settings>) => {
    setState(current => changes(merge(current.settings, edit), current.settings, current.pending))
  }, [])

  const reconcile = useCallback((remote: unknown, sent?: Settings) => {
    setState(current => {
      // Acknowledgements cover only the snapshot sent. Keep edits made during the request.
      const remaining = sent ? changes(current.settings, sent) : current
      if (remote == null) return changes(current.settings, DEFAULT_SETTINGS, remaining.pending)
      const merged = merge(normalizeSettings(remote), remaining.patch)
      return { ...remaining, settings: merged }
    })
  }, [])

  return { settings, update, patch, reconcile }
}
