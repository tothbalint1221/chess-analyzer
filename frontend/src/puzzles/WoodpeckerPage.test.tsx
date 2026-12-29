import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { HttpApiClient } from '../api'
import { DEFAULT_SETTINGS } from '../settings'
import { WoodpeckerPage } from './WoodpeckerPage'

vi.mock('../components/Board', () => ({
  Board: ({ onMove }: { onMove?: (move: string) => void }) =>
    <button disabled={!onMove} onClick={() => onMove?.('a1h1')}>Play alternate mate</button>,
}))

test('a solver-first Woodpecker puzzle records the cycle once and leaves the regular rating alone', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  const api = new HttpApiClient()
  const cycle = { number: 1, total: 2, done: 0, solved: 0, seconds: 0, planned_days: 28,
    started_at: '2026-01-01', deadline: '2026-01-29', finished_at: null }
  vi.spyOn(api, 'woodpeckerSets').mockResolvedValue([{ id: 'a', title: 'Training', size: 2,
    version: 1, levels: { easy: 2, medium: 0, hard: 0 } }])
  vi.spyOn(api, 'currentWoodpecker').mockResolvedValue({
    status: 'none', run: null, cycle: null, daily_target: null, next_puzzle: null,
  })
  vi.spyOn(api, 'startWoodpecker').mockResolvedValue({
    status: 'solving', cycle, daily_target: 1,
    run: { id: 8, set_id: 'a', set_version: 1, started_at: cycle.started_at, finished_at: null, end_reason: null },
    next_puzzle: { id: 'm', source: 'polgar', rating: 0, opponent_first: false,
      fen: '7k/8/5KQ1/8/8/8/8/R7 w - - 0 1', moves: ['g6g7'], themes: ['mate'] },
  })
  const record = vi.spyOn(api, 'recordWoodpecker').mockResolvedValueOnce({
    cycle: { ...cycle, done: 1, solved: 1 }, duplicate: false,
    next_puzzle: { id: 'n', source: 'polgar', rating: 0, opponent_first: false,
      fen: '7k/8/5KQ1/8/8/8/8/R7 w - - 0 1', moves: ['a1h1'], themes: ['mate'] },
  }).mockResolvedValue({
    cycle: { ...cycle, done: 2, solved: 2 }, duplicate: false, next_puzzle: null,
  })
  const rated = vi.spyOn(api, 'submitAttempt')
  const analyze = vi.fn()
  const click = async (label: string) => act(async () => {
    Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes(label))!.click()
  })
  try {
    await act(async () => root.render(<WoodpeckerPage api={api} settings={DEFAULT_SETTINGS} back={vi.fn()} onAnalyze={analyze}/>))
    await click('Start training')
    await click('Analyze')
    expect(analyze).not.toHaveBeenCalled()
    const arrow = (key: string) => act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key })) })
    await arrow('ArrowRight')
    expect(container.textContent).toContain('Find the best move')
    await click('Play alternate mate')
    const toggle = container.querySelector<HTMLButtonElement>('[aria-label="Hide puzzle panel"]')!
    await act(async () => toggle.click())
    expect(container.querySelector('.puzzle-session[hidden]')).not.toBeNull()
    expect(container.querySelector('progress')?.value).toBe(1)
    await act(async () => toggle.click())
    expect(container.textContent).toContain('Checkmate!')
    await arrow('ArrowLeft')
    expect(container.textContent).not.toContain('Checkmate!')
    await click('Analyze')
    expect(analyze).toHaveBeenCalledWith(expect.objectContaining({ moves: ['a1h1'], ply: 0 }), 'white')
    await arrow('ArrowRight')
    expect(container.textContent).toContain('Checkmate!')
    expect(record).toHaveBeenCalledExactlyOnceWith({ run_id: 8, puzzle_id: 'm', cycle: 1,
      solved: true, hinted: false, seconds: expect.any(Number) })
    expect(rated).not.toHaveBeenCalled()
    await act(async () => toggle.click())
    const workspace = container.querySelector('.board-workspace')!
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Fullscreen board"]')!.click())
    await click('Next puzzle')
    expect(container.querySelector('.board-workspace') === workspace).toBe(true)
    expect(workspace.getAttribute('data-full')).toBe('true')
    expect(workspace.getAttribute('data-solo')).toBe('true')
    expect(container.textContent).toContain('Find the best move')
    expect(record).toHaveBeenCalledTimes(1)
    await click('Play alternate mate')
    expect(record).toHaveBeenCalledTimes(2)
    expect(record.mock.calls[1][0].puzzle_id).toBe('n')
    expect(container.textContent).toContain('View progress')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
