import { useCallback, useEffect, useState } from 'react'
import { applySettings, watchSystemTheme } from './applySettings'
import { normalizeSettings } from './normalizeSettings'
import type { SettingsStore } from './SettingsStore'
import type { Settings } from './types'

/** Current settings, kept on the page and in the store. update() applies and saves at once. */
export function useSettings(store: SettingsStore) {
  const [settings, setSettings] = useState<Settings>(() => store.load())

  useEffect(() => {
    applySettings(settings)
    if (settings.theme !== 'system') return
    return watchSystemTheme(() => applySettings(settings))
  }, [settings])

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((current) => {
        const next = normalizeSettings({
          ...current,
          ...patch,
          shortcuts: { ...current.shortcuts, ...patch.shortcuts },
        })
        store.save(next)
        return next
      })
    },
    [store],
  )

  return { settings, update }
}
