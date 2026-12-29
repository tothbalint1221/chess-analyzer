import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { DEFAULT_POSITION } from 'chess.js'
import { expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings'
import { PuzzleLine } from './PuzzleLine'
import { PuzzleSession } from './PuzzleSession'

vi.mock('../components/Board', () => ({
  Board: ({ onMove }: { onMove?: (move: string) => void }) =>
    <button disabled={!onMove} onClick={() => onMove?.('d2d4')}>Wrong move</button>,
}))

test.each(['custom', 'woodpecker'] as const)('%s keeps revealed moves beyond the cursor, but hides them before reveal', async mode => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const container = document.createElement('div')
  const root = createRoot(container)
  const moves = ['e2e4', 'e7e5', 'g1f3']
  const line = new PuzzleLine({ id: 'test', source: 'lichess', fen: DEFAULT_POSITION,
    opponent_first: false, moves, rating: 1200, themes: [] })
  const analyze = vi.fn()
  const click = async (label: string) => {
    const button = [...container.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!
    await act(async () => button.click())
  }
  try {
    await act(async () => root.render(<PuzzleSession line={line} mode={mode} settings={DEFAULT_SETTINGS}
      attemptKey="test" collapsed={false} setCollapsed={vi.fn()} history={null} busy={false}
      back={vi.fn()} next={vi.fn()} submit={async () => null} onAnalyze={analyze}/>))
    await click('Wrong move')
    await click('Analyze')
    expect(analyze).toHaveBeenLastCalledWith(expect.objectContaining({ moves: ['d2d4'], ply: 1 }), 'white')
    await click('Show solution')
    await click('Analyze')
    expect(analyze).toHaveBeenLastCalledWith(expect.objectContaining({ moves, ply: 1 }), 'white')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })) })
    await click('Analyze')
    expect(analyze).toHaveBeenLastCalledWith(expect.objectContaining({ moves, ply: 0 }), 'white')
    await click('Nf3')
    await click('Analyze')
    expect(analyze).toHaveBeenLastCalledWith(expect.objectContaining({ moves, ply: 3 }), 'white')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
