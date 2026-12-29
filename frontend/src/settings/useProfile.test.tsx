import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { HttpApiClient } from '../api'
import { LocalStorageSettingsStore } from './SettingsStore'
import { useProfile } from './useProfile'

test('retry waits for fresh settings and a reload keeps only the pending edits', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const store = new LocalStorageSettingsStore('retry-test')
  let online = true
  let gate = Promise.resolve()
  let remote = { theme: 'dark', sound: true, engine: { depth: 10, lines: 3 } }
  const writes: unknown[] = []
  const api = new HttpApiClient('/api', async (path, init) => {
    if (path === '/api/stats') return Response.json({ lines: [] })
    if (path === '/api/profile') {
      await gate
      return online ? Response.json({ favorites: [], settings: remote }) : new Response(null, { status: 503 })
    }
    const body = JSON.parse(String(init?.body))
    writes.push([init?.method, body])
    await gate
    if (!online) return new Response(null, { status: 503 })
    remote = { ...remote, ...body, engine: { ...remote.engine, ...body.engine } }
    return Response.json(remote)
  })
  let state!: ReturnType<typeof useProfile>
  function Profile() {
    state = useProfile(api, store)
    return null
  }
  const root = createRoot(document.createElement('div'))
  try {
    await act(async () => root.render(<Profile/>))
    online = false
    await act(async () => state.update({ theme: 'light' }))
    expect(state.warning).toContain('browser only')
    writes.length = 0
    await act(async () => state.reload())
    expect(writes).toEqual([])
    expect(state.warning).toContain('unavailable')
    await act(async () => state.update({ engine: { ...state.settings.engine, depth: 14 } }))
    await act(async () => root.render(null))
    await act(async () => root.render(<Profile/>))
    expect(state.settings.theme).toBe('light')
    expect(writes).toEqual([])
    remote.sound = false
    remote.engine.lines = 5
    online = true
    let release!: () => void
    gate = new Promise(resolve => { release = resolve })
    await act(async () => state.reload())
    expect(writes).toEqual([])
    await act(async () => release())
    expect(writes).toEqual([['PATCH', { theme: 'light', engine: { depth: 14 } }]])
    expect(state.settings).toMatchObject({ theme: 'light', sound: false, engine: { depth: 14, lines: 5 } })
    expect(state.warning).toBe('')
    await act(async () => root.render(<Profile key="reopened"/>))
    expect(writes).toHaveLength(1)

    // The second edit reverts a value while its first write is still in flight.
    gate = new Promise(resolve => { release = resolve })
    await act(async () => state.update({ sound: true }))
    await act(async () => state.update({ sound: false, shortcuts: { ...state.settings.shortcuts, flip: 'z' } }))
    expect(writes.slice(1)).toEqual([['PATCH', { sound: true }]])
    await act(async () => release())
    expect(writes.slice(2)).toEqual([['PATCH', { sound: false, shortcuts: { flip: 'z' } }]])
    expect(state.settings).toMatchObject({ sound: false, shortcuts: { flip: 'z' } })
  } finally {
    await act(async () => root.unmount())
    localStorage.removeItem('retry-test')
    vi.unstubAllGlobals()
  }
})
