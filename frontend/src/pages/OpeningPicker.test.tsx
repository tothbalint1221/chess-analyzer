import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import type { ApiClient, StartResponse } from '../api'
import { OpeningPicker } from './OpeningPicker'

// Lets React run effects in a test environment.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const session: StartResponse = { session_id: 's1', fen: 'fen', bot_move: 'e2e4', done: false }

function fakeApi(): ApiClient {
  return {
    getOpenings: async () => [
      {
        id: 'french',
        name: 'French Defense',
        lines: [
          { id: 'advance', name: 'Advance Variation', moves: 8 },
          { id: 'winawer', name: 'Winawer Variation', moves: 6 },
        ],
      },
    ],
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

  await act(async () => root.render(<OpeningPicker api={api} onStart={onStart} onColorChange={onColorChange} />))

  const lineSelect = container.querySelector<HTMLSelectElement>('select[name="line"]')!
  await act(async () => {
    lineSelect.value = 'winawer'
    lineSelect.dispatchEvent(new Event('change', { bubbles: true }))
  })
  const black = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Black')!
  await act(async () => black.click())
  const start = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Start training')!
  await act(async () => start.click())

  const settings = { opening_id: 'french', line_id: 'winawer', color: 'black', depth: 6 }
  expect(api.startTraining).toHaveBeenCalledWith(settings)
  expect(onStart).toHaveBeenCalledWith(session, settings, { opening: 'French Defense', line: 'Winawer Variation' })
  expect(onColorChange).toHaveBeenCalledWith('black')

  root.unmount()
})
