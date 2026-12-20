import { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MoveOrder, hasIdeaBadge } from './MoveOrder'
import { createRoot } from 'react-dom/client'
import { DEFAULT_POSITION } from 'chess.js'
import { expect, test, vi } from 'vitest'
import { HttpApiClient } from '../api'
import type { SavedGame } from '../api/GamesApiClient'
import { DEFAULT_SETTINGS } from '../settings'
import { GamesPage } from '../pages/GamesPage'
import { replay } from './review'

test('move order compares both sequences and only highlights a sound move', () => {
  for (const example of [
    { start_fen: 'r2qk2r/p1pnbppp/1p2pn2/3pNb2/Q2P1B2/2P5/PP2PPPP/RN2KB1R w KQkq - 4 8',
      moves: ['e5c6', 'd8c8', 'e2e4'], label: 'good', reply: 'b6b5', expected: '8.e4 Qc8 9.Nc6' },
    { start_fen: 'r2q1rk1/1b2bpp1/p6p/2p1N3/3Pp3/P5Q1/1P3PPP/R1B1R1K1 b - - 1 17',
      moves: ['g8h8', 'c1e3', 'c5d4'], label: 'miss', reply: null, expected: '17...cxd4 18.Be3 Kh8' },
  ] as const) {
    const positions = replay({ start_fen: example.start_fen, moves: [...example.moves] })
    const score = { cp: 0, mate: null }
    const move = { ply: 1, uci: example.moves[0], san: positions[1].san, label: example.label,
      best: example.moves[2], before: score, after: score,
      idea: { kind: 'transposition' as const, better: example.moves[2], completed: 3, reply: example.reply } }
    const html = renderToStaticMarkup(<MoveOrder move={move} positions={positions}/>)
    expect(html).toContain(example.expected)
    expect(html.includes('8...b5')).toBe(!!example.reply)
    expect(hasIdeaBadge(move)).toBe(example.label === 'good')
  }
})

test('replay keeps the side and move number from PGN starting positions', () => {
  const [, move] = replay({ start_fen: '8/8/8/8/8/8/2p2K2/7k b - - 0 42', moves: ['c2c1n'] })
  expect(move).toMatchObject({ san: 'c1=N', number: 42, turn: 'b' })
})

test('import defaults to Rapid, review a mistake and explore the best move without changing the game', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const container = document.createElement('div')
  const root = createRoot(container)
  const open = vi.fn()
  const game: SavedGame = { id: 'a', moves: ['e2e4', 'e7e5'], start_fen: DEFAULT_POSITION, white: 'Alice', black: 'Bob',
    source: 'chesscom', pgn: '1. e4 e5 *', white_elo: null, black_elo: null, user_color: 'white', played_at: null,
    clocks: [599, 9.5], opening: null, plies: 2, review: null, result: '*', time_class: 'rapid' }
  const api = new HttpApiClient()
  const list = vi.spyOn(api, 'listGames').mockResolvedValue({ games: [], total: 0 })
  const request = vi.spyOn(api, 'importGames').mockResolvedValue({ imported: 1, skipped: 0, games: [game] })
  vi.spyOn(api, 'getGame').mockImplementation(async () => ({ ...game, review: reviewed ? review : null }))
  let reviewed = false
  const review = { status: 'done' as const, progress: 1, depth: 10, rules: 'chesscom' as const, accuracy: null,
    moves: [{ ply: 1, uci: 'e2e4', san: 'e4', best: 'd2d4', label: 'mistake' as const,
      motifs: [{ kind: 'fork' as const, from: 'e4', to: ['d5', 'f5'] }],
      before: { cp: 10, mate: null }, after: { cp: -100, mate: null } }] }
  vi.spyOn(api, 'reviewGame').mockImplementation(async () => { reviewed = true; return review })
  vi.spyOn(api, 'getReview').mockResolvedValue(review)
  const click = async (label: string) => act(async () => {
    const buttons = [...container.querySelectorAll('button')]
    buttons.find(b => b.textContent === label || b.getAttribute('aria-label') === label)!.click()
  })
  try {
    const settings = { ...DEFAULT_SETTINGS, reviewRules: 'lichess' as const }
    await act(async () => root.render(<GamesPage api={api} settings={settings} onAnalyze={open}/>))
    const input = container.querySelector<HTMLInputElement>('.game-import input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Alice')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    list.mockResolvedValue({ games: [game], total: 1 })
    await act(async () => { container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(request).toHaveBeenCalledWith({ source: 'chesscom', username: 'Alice', time_classes: ['rapid'], limit: 10 })
    await click('Open game')
    await click('Review game')
    expect(api.reviewGame).toHaveBeenCalledWith(game.id, expect.objectContaining({ rules: 'lichess' }))
    await click('Jump to ply 1')
    expect(container.querySelector('.player time')?.textContent).toBe('09:59')
    expect(container.querySelectorAll('.motif-fork path').length).toBeGreaterThanOrEqual(2)
    expect(container.querySelector('.move-flash')).not.toBeNull()
    await act(async () => root.render(<GamesPage api={api} settings={{ ...settings, moveAnimations: false }} onAnalyze={open}/>))
    expect(container.querySelector('.move-flash')).toBeNull()
    expect(container.querySelector('.board-badge')?.textContent).toBe('?')
    expect(container.querySelector('.game-feedback')?.textContent).toContain('mistake')
    await click('Try d4')
    expect(container.querySelector('.review-motifs, .player time')).toBeNull()
    expect(container.querySelector('.board-badge')).toBeNull()
    await click('Analyze position')
    expect(open).toHaveBeenLastCalledWith(['d2d4'])
    await click('Return to game')
    await click('mistake · 1')
    expect(container.querySelector('.game-feedback')?.textContent).toContain('mistake')
    await click('Last move')
    expect(container.querySelector('[aria-label="black remaining time"]')?.textContent).toBe('00:09.5')
    await click('Analyze position')
    expect(open).toHaveBeenLastCalledWith(game.moves)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
