import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import type { ApiClient, StartResponse } from '../api'
import { OpeningPicker } from './OpeningPicker'

// Lets React run effects in a test environment.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const session: StartResponse = { session_id: 's1', fen: 'fen', bot_move: 'e2e4', done: false }

function fakeApi(): ApiClient {
  const opening = {
    id: 'french', name: 'French Defense', lines: [
      { id: 'advance', name: 'Advance Variation', variation: 'Advance', moves: 1,
        pgn: '1. e4', uci: ['e2e4'], variation_ply: 1 },
      { id: 'winawer', name: 'Winawer Variation', variation: 'Winawer', moves: 6,
        pgn: '1. e4 e6 2. d4 d5 3. Nc3 Bb4', uci: ['e2e4','e7e6','d2d4','d7d5','b1c3','f8b4'], variation_ply: 5 },
    ],
  }
  return {
    getOpenings: async () => [opening],
    getOpening: async () => opening,
    startTraining: vi.fn(async () => session),
    playMove: vi.fn(),
    getHint: vi.fn(),
  }
}

test('starts training with the chosen line, color and depth', async () => {
  const api = fakeApi()
  const onStart = vi.fn()
  const onColorChange = vi.fn()
  const container = document.createElement('div')
  const root = createRoot(container)

  await act(async () => root.render(<OpeningPicker active onPreview={vi.fn()} api={api} onStart={onStart} onColorChange={onColorChange} />))

  const lineSelect = container.querySelectorAll('select')[1]
  await act(async () => {
    lineSelect.value = 'Winawer'
    lineSelect.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click())
  const black = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Black')!
  await act(async () => black.click())
  const start = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Start training')!
  await act(async () => start.click())

  const settings = { opening_id: 'french', line_id: 'winawer', color: 'black', depth: 6, start_ply: 5 }
  expect(api.startTraining).toHaveBeenCalledWith(settings)
  expect(onStart).toHaveBeenCalledWith(session, settings, expect.objectContaining({ prefix: ['e2e4','e7e6','d2d4','d7d5','b1c3'] }))
  expect(onColorChange).toHaveBeenCalledWith('black')

  await act(async () => root.unmount())
})

test('Clear cancels a pending selection and resets the board until another opening is chosen', async () => {
  const api = fakeApi()
  const original = api.getOpening
  let finish!: () => void
  api.getOpening = id => new Promise(resolve => { finish = () => resolve(original(id)) })
  const box = document.createElement('div')
  const root = createRoot(box)
  const preview = vi.fn()
  try {
    await act(async () => root.render(<OpeningPicker active onPreview={preview} api={api} onStart={vi.fn()} onColorChange={vi.fn()}/>))
    await act(async () => [...box.querySelectorAll('button')].find(button => button.textContent === 'Clear')!.click())
    await act(async () => finish())
    expect(box.querySelector('select')?.value).toBe('')
    expect(box.querySelector<HTMLButtonElement>('.picker__start')?.disabled).toBe(true)
    expect(preview).toHaveBeenLastCalledWith(undefined)
  } finally { await act(async () => root.unmount()) }
})
