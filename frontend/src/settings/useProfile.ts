import { useEffect, useMemo, useRef, useState } from 'react'
import type { LineStats, ProfileApiClient, ProfileResponse } from '../api'
import { Favorites, type PickerProfile } from '../training/Favorites'
import { useSettings } from './useSettings'
import type { SettingsStore } from './SettingsStore'

export function useProfile(api: ProfileApiClient, store: SettingsStore, completedId?: string) {
  const { settings, update, patch, reconcile } = useSettings(store)
  const [profile, setProfile] = useState<ProfileResponse>()
  const [stats, setStats] = useState<LineStats[]>()
  const [problem, setProblem] = useState('')
  const [statsError, setStatsError] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [retry, setRetry] = useState(0)
  const [loaded, setLoaded] = useState(-1)
  const sending = useRef(false)

  useEffect(() => {
    let active = true
    api.getProfile().then(data => {
      if (!active) return
      if (!Array.isArray(data.favorites)) throw Error('Invalid profile')
      reconcile(data.settings)
      setLoaded(retry)
      setSaveError(false)
      setProfile(data)
      setProblem('')
    }).catch(() => { if (active) setProblem('Profile unavailable. Settings are saved in this browser only.') })
    return () => { active = false }
  }, [api, reconcile, retry])

  useEffect(() => {
    if (loaded !== retry || saveError || sending.current || !Object.keys(patch).length) return
    sending.current = true
    api.patchSettings(patch).then(saved => {
      sending.current = false
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw Error('Invalid settings')
      reconcile(saved, settings)
    }).catch(() => {
      sending.current = false
      setSaveError(true)
    })
  }, [api, loaded, retry, saveError, patch, settings, reconcile])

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
    update,
    warning: problem || (saveError ? 'Settings saved in this browser only.' : statsError ? 'Stats unavailable.' : ''),
    reload: () => setRetry(value => value + 1),
  }
}
