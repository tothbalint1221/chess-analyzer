import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings'
import type { Training } from '../training/types'
import { StockfishPractice } from './StockfishPractice'

const board = vi.hoisted(() => ({ props: {} as { fen?: string; onMove?: (uci: string, end: number) => void } }))
const reply = vi.hoisted(() => vi.fn(async () => 'b8c6'))

vi.mock(import('./Board'), () => ({ Board: (props: typeof board.props) => { board.props = props; return <div/> } }))
vi.mock(import('./BoardFrame'), () => ({
  BoardFrame: ({ children, onAnalyze }: { children: ReactNode; onAnalyze?: () => void }) =>
    <div><button className="analyze-position" onClick={onAnalyze}>Analyze</button>{children}</div>,
}))
vi.mock(import('../sound'), async original => ({ ...await original(), useSound: () => () => {} }))
vi.mock(import('../analysis'), async original => ({
  ...await original(),
  EngineContinuation: class {
    async judge() { return { accepted: true, best: '' } }
    reply = reply
  } as never,
}))

const training = { settings: { color: 'white' }, names: { opening: 'Italian', line: 'Main' }, moves: ['e4', 'e5'] } as unknown as Training
const wait = (ms: number) => act(() => new Promise(resolve => setTimeout(resolve, ms)))
const key = (name: string) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true })) })

test('reviewing earlier moves pauses the bot and the board until the live position is back', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const analyze = vi.fn()
  const status = () => host.querySelector('[role=status]')!.textContent
  const moves = () => [...host.querySelectorAll('.move')].map(move => move.textContent)
  await act(async () => {
    root.render(<StockfishPractice api={{} as never} mode="stockfish" engineAvailable training={training} active
      settings={DEFAULT_SETTINGS} orientation="white" onAnalyze={analyze} onExit={() => {}} onSound={() => {}}
      onFlip={() => {}} setWidth={() => {}}/>)
  })
  try {
    await key('ArrowLeft')
    expect(status()).toMatch(/Reviewing move 1 of 2/)
    expect(board.props.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(board.props.onMove).toBeUndefined()
    const openAnalysis = () => host.querySelector<HTMLButtonElement>('.analyze-position')!.click()
    openAnalysis()
    expect(analyze).toHaveBeenLastCalledWith(['e4', 'e5'], 1)
    await key('Home')
    openAnalysis()
    expect(analyze).toHaveBeenLastCalledWith(['e4', 'e5'], 0)
    await key('End')
    openAnalysis()
    expect(analyze).toHaveBeenLastCalledWith(['e4', 'e5'], 2)
    expect(status()).toBe('Your turn')

    await act(async () => board.props.onMove!('g1f3', performance.now()))
    expect(reply).toHaveBeenCalledOnce()
    await act(async () => { (host.querySelector('.move') as HTMLButtonElement).click() })
    await wait(600)
    expect(moves()).toHaveLength(3)

    await key('ArrowDown')
    await wait(600)
    expect(moves()).toHaveLength(4)
    expect(status()).toBe('Your turn')
  } finally {
    act(() => root.unmount())
    host.remove()
  }
})
