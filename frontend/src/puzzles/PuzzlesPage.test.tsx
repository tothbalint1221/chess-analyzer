import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { DEFAULT_POSITION } from 'chess.js'
import { expect, test, vi } from 'vitest'
import { HttpApiClient } from '../api'
import { DEFAULT_SETTINGS } from '../settings'
import { PuzzlesPage } from './PuzzlesPage'

test('clicking a rating change opens that puzzle without submitting an attempt', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const container = document.createElement('div')
  const root = createRoot(container)
  const api = new HttpApiClient()
  vi.spyOn(api, 'puzzleThemes').mockResolvedValue({ rating: 1453, themes: [] })
  vi.spyOn(api, 'puzzleAttempts').mockResolvedValue({ next: null, items: [
    { id: 1, puzzle_id: 'prior', solved: false, delta: -47, rating_after: 1453, at: '2026-12-21' },
  ] })
  const open = vi.spyOn(api, 'puzzle').mockResolvedValue({ id: 'prior', fen: DEFAULT_POSITION,
    moves: ['e2e4', 'e7e5'], rating: 1400, themes: ['opening'], source: 'lichess' })
  const submit = vi.spyOn(api, 'submitAttempt')
  try {
    await act(async () => root.render(<PuzzlesPage api={api} settings={DEFAULT_SETTINGS}/>))
    const button = container.querySelector<HTMLButtonElement>('.puzzle-history button')!
    expect(button.textContent).toBe('-47')
    await act(async () => button.click())
    expect(open).toHaveBeenCalledWith('prior')
    expect(container.querySelector('.puzzle-prompt')?.textContent).toContain('#prior')
    const workspace = container.querySelector('.board-workspace')
    const attempt = container.querySelector('.puzzle-play')
    await act(async () => container.querySelector<HTMLButtonElement>('.puzzle-history button')!.click())
    expect(container.querySelector('.board-workspace') === workspace).toBe(true)
    expect(container.querySelector('.puzzle-play') === attempt).toBe(false)
    expect(submit).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
