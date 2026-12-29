import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { StockfishPractice } from './components/StockfishPractice'
import { DEFAULT_SETTINGS } from './settings'
import { Chess } from 'chess.js'
import { MastersContinuation } from './analysis/MastersContinuation'
import { HttpApiClient } from './api'

test('Masters accepts listed alternatives and uses the first reply, without repeated lookups', async () => {
  const fen = new Chess().fen()
  const fetcher = vi.fn(async (_url: string | URL | Request) =>
    Response.json({ moves: [{ uci: 'e2e4' }, { uci: 'd2d4' }] }))
  const practice = new MastersContinuation(new HttpApiClient('/api', fetcher))
  await practice.prepare(fen)
  expect((await practice.judge(fen, 'd2d4')).accepted).toBe(true)
  expect(await practice.judge(fen, 'a2a3')).toEqual({ accepted: false, best: 'e2e4' })
  expect(await practice.reply(fen)).toBe('e2e4')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(new URL(String(fetcher.mock.calls[0][0]), 'http://localhost').searchParams.get('fen')).toBe(fen)
})

test('switching from Masters to Stockfish keeps the last master reply on the board', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const board = new Chess()
  board.move('e4')
  board.move('e6')
  const fen = board.fen()
  const after = board.move('d4').after
  const getMasters = vi.fn(async (position: string) => ({
    total: position === fen ? 1 : 0, opening: null,
    moves: position === fen ? [{ uci: 'd2d4', san: 'd4', games: 1, white: 1, black: 0, draws: 0 }] : [],
  }))
  const api = Object.assign(new HttpApiClient(), { getMasters })
  const container = document.createElement('div')
  const root = createRoot(container)
  const onAnalyze = vi.fn()
  try {
    await act(async () => root.render(<StockfishPractice api={api} mode="masters" active engineAvailable
      settings={{ ...DEFAULT_SETTINGS, sound: false }} orientation="black"
      onExit={vi.fn()} onFlip={vi.fn()} onSound={vi.fn()} onAnalyze={onAnalyze} setWidth={vi.fn()}
      training={{
        settings: { opening_id: 'french', line_id: 'base', color: 'black', depth: 2 },
        state: { session_id: 'test', fen, bot_move: null, done: true },
        names: { opening: 'French Defense', line: 'Base' }, moves: ['e4', 'e6'],
      }}/>))
    await act(async () => { vi.advanceTimersByTime(450) })
    expect(getMasters).toHaveBeenLastCalledWith(after)
    expect(container.textContent).toContain('No master games')
    await act(async () => container.querySelector<HTMLButtonElement>('.continue-session .primary')!.click())
    expect(container.querySelector('.continue-session .notice')?.textContent).toBe('Your turn')
    await act(async () => container.querySelector<HTMLButtonElement>('.analyze-position')!.click())
    expect(onAnalyze).toHaveBeenCalledWith(['e4', 'e6', 'd4'], 3)
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
