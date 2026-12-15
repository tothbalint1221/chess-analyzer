import { useEffect, useMemo, useRef, useState } from 'react'
import type { LineStats, ProfileApiClient, ProfileResponse } from '../api'
import { Favorites, type PickerProfile } from '../training/Favorites'
import { normalizeSettings } from './normalizeSettings'
import { useSettings } from './useSettings'
import type { SettingsStore } from './SettingsStore'
import type { Settings } from './types'

export function useProfile(api: ProfileApiClient, store: SettingsStore, completedId?: string) {
  const { settings, update } = useSettings(store)
  const [profile, setProfile] = useState<ProfileResponse>()
  const [stats, setStats] = useState<LineStats[]>()
  const [problem, setProblem] = useState('')
  const [statsError, setStatsError] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [retry, setRetry] = useState(0)
  const changed = useRef<Partial<Settings>>({})
  const last = useRef('')
  const queue = useRef(Promise.resolve())

  useEffect(() => {
    let active = true
    api.getProfile().then(data => {
      if (!active) return
      if (!Array.isArray(data.favorites)) throw Error('Invalid profile')
      if (data.settings) {
        const saved = normalizeSettings(data.settings)
        last.current = JSON.stringify(saved)
        update({ ...saved, ...changed.current })
      } else last.current = ''
      setProfile(data)
      setProblem('')
    }).catch(() => { if (active) setProblem('Profile unavailable. Settings are saved in this browser only.') })
    return () => { active = false }
  }, [api, update, retry])

  useEffect(() => {
    if (!profile) return
    const key = JSON.stringify(settings)
    if (key === last.current) return
    last.current = key
    // Keep rapid changes in order, even on a slow connection.
    queue.current = queue.current.then(async () => {
      try {
        await api.saveSettings({ ...settings })
        setSaveError(false)
        if (key === last.current) changed.current = {}
      } catch {
        if (key === last.current) {
          last.current = ''
          setSaveError(true)
        }
      }
    })
  }, [api, profile, settings, retry])

  useEffect(() => {
    let active = true
    api.getStats().then(data => {
      if (!active) return
      if (!Array.isArray(data.lines)) throw Error('Invalid stats')
      setStats(data.lines)
      setStatsError(false)
    }).catch(() => { if (active) setStatsError(true) })
    return () => { active = false }
  }, [api, completedId, retry])

  const favorites = useMemo(() => new Favorites(profile?.favorites), [profile?.favorites])
  const earned = useMemo(() => new Set(stats?.filter(s => s.checked)
    .map(s => [s.opening_id, s.line_id, s.color].join(':'))), [stats])

  async function toggle(key: string) {
    if (!profile || saving) return
    setSaving(true)
    try {
      const remove = favorites.has(key)
      if (remove) await api.removeFavorite(key)
      else await api.addFavorite(key)
      setProfile({ ...profile, favorites: remove ? profile.favorites.filter(k => k !== key) : [...profile.favorites, key] })
      setProblem('')
    } catch { setProblem('Could not update favorites.') }
    finally { setSaving(false) }
  }

  const picker: PickerProfile | undefined = profile && {
    favorites, saving, toggle,
    checked: (id, line, color) => earned.has([id, line, color].join(':')),
  }
  return {
    settings, picker, stats, name: profile?.name,
    update(patch: Partial<Settings>) {
      changed.current = { ...changed.current, ...patch }
      update(patch)
    },
    warning: problem || (saveError ? 'Settings saved in this browser only.' : statsError ? 'Stats unavailable.' : ''),
    reload: () => setRetry(value => value + 1),
  }
}
