import { expect, test } from 'vitest'
import { LocalStorageSettingsStore } from './SettingsStore'
import { DEFAULT_SETTINGS } from './types'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  }
}

test('saved settings come back the same', () => {
  const store = new LocalStorageSettingsStore('key', memoryStorage())
  const settings = { ...DEFAULT_SETTINGS, theme: 'light' as const, boardStyle: 'walnut' as const }

  store.save(settings)

  expect(store.load()).toEqual(settings)
})

test('a broken save gives the defaults', () => {
  const store = new LocalStorageSettingsStore('key', memoryStorage({ key: '{not json' }))

  expect(store.load()).toEqual(DEFAULT_SETTINGS)
})

test('an old or partly wrong save keeps the good values and fills the rest', () => {
  const old = { theme: 'light', accent: 'red', boardStyle: 'marble', shortcuts: { flip: 'x' } }
  const store = new LocalStorageSettingsStore('key', memoryStorage({ key: JSON.stringify(old) }))

  const settings = store.load()

  expect(settings.theme).toBe('light')
  expect(settings.accent).toBe(DEFAULT_SETTINGS.accent)
  expect(settings.boardStyle).toBe(DEFAULT_SETTINGS.boardStyle)
  expect(settings.shortcuts).toEqual({ ...DEFAULT_SETTINGS.shortcuts, flip: 'x' })
})

test('an old save without engine settings gets the defaults, wrong engine values are fixed', async () => {
  const { normalizeSettings, DEFAULT_SETTINGS } = await import('./index')
  expect(normalizeSettings({ theme: 'light' }).engine).toEqual(DEFAULT_SETTINGS.engine)
  expect(normalizeSettings({ engine: { lines: 9, depth: 20, evalBar: false } }).engine)
    .toEqual({ ...DEFAULT_SETTINGS.engine, depth: 20, evalBar: false })
})
