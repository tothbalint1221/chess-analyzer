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
import { GamePlayer } from './GamePlayer'
import { advance, replay } from './review'
import { useReviewLine } from './useReviewLine'
import { reviewTree } from '../analysis/reviewTree'
import { currentLine, ROOT } from '../analysis'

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

test('a manual Bxh6 replaces the previous search and keeps the original return point', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const api = new HttpApiClient()
  const capture = advance('r2q1rk1/1b2bpp1/p6p/2p1N3/3Pp3/P5Q1/1P3PPP/R1B1R1K1 b - - 1 17', 'c5d4')
  const bishop = advance(capture.fen, 'c1h6')
  let finishOld!: () => void
  const evaluate = vi.spyOn(api, 'evaluate')
    .mockImplementationOnce(() => new Promise(resolve => {
      finishOld = () => resolve({ fen: capture.fen, lines: [], depth: 10 })
    }))
    .mockResolvedValueOnce({ fen: bishop.fen, depth: 10, lines: [{ score_cp: -196, mate: null, moves: ['e7f6'] }] })
  let line!: ReturnType<typeof useReviewLine>
  function Probe() {
    line = useReviewLine(api, true, true, 10)
    return null
  }
  const root = createRoot(document.createElement('div'))
  try {
    await act(async () => root.render(<Probe/>))
    await act(async () => line.play(capture, 34))
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    await act(async () => line.play(bishop, 33))
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    await act(async () => finishOld())
    expect(evaluate).toHaveBeenLastCalledWith({ fen: bishop.fen, depth: 10, lines: 1 })
    expect(line.branch?.moves.map(m => m.san)).toEqual(['cxd4', 'Bxh6', 'Bf6'])
    expect(line.branch?.returnPly).toBe(34)
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})

test('replay keeps the side and move number from PGN starting positions', () => {
  const [, move] = replay({ start_fen: '8/8/8/8/8/8/2p2K2/7k b - - 0 42', moves: ['c2c1n'] })
  expect(move).toMatchObject({ san: 'c1=N', number: 42, turn: 'b' })
})

test.each([
  ['chesscom', 'lichess', 'brilliant'],
  ['lichess', 'chesscom', 'best'],
] as const)('32.Qxf7 keeps the saved %s verdict when local rules are %s', async (rules, local, label) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const container = document.createElement('div')
  const root = createRoot(container)
  const api = new HttpApiClient()
  const status = { status: 'done' as const, progress: 1 }
  vi.spyOn(api, 'getGame').mockResolvedValue({
    id: 'sacrifice', moves: ['d7f7'], start_fen: '5r1k/p2Q1rpp/1p6/4R3/6P1/P1PP3q/6n1/2KR4 w - - 5 32',
    white: 'Alice', black: 'Bob', source: 'lichess', pgn: '32. Qxf7 *', white_elo: null, black_elo: null,
    user_color: 'white', played_at: null, opening: null, plies: 1, review: status, result: '*', time_class: null,
  })
  vi.spyOn(api, 'getReview').mockResolvedValue({ ...status, depth: 10, rules, accuracy: null,
    moves: [{ ply: 1, uci: 'd7f7', san: 'Qxf7', best: 'd7f7', label,
      before: { cp: 638, mate: null }, after: { cp: 564, mate: null } }] })
  try {
    await act(async () => root.render(<GamePlayer api={api} id="sacrifice" active
      settings={{ ...DEFAULT_SETTINGS, reviewRules: local }} options={{ depth: 18, rules: local }}
      change={vi.fn()} back={vi.fn()} onAnalyze={vi.fn()}/>))
    const count = container.querySelector<HTMLButtonElement>(`[aria-label="${label} by white: 1"]`)
    expect(count).not.toBeNull()
    await act(async () => count!.click())
    expect(container.querySelector('.game-feedback strong')?.textContent).toContain('Qxf7 · ' + label)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

test('resuming a review uses its saved settings even when this device has different defaults', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const container = document.createElement('div')
  const root = createRoot(container)
  const api = new HttpApiClient()
  const status = { status: 'running' as const, progress: 0.5 }
  const saved = { depth: 18, rules: 'lichess' as const }
  vi.spyOn(api, 'getGame').mockResolvedValue({
    id: 'a', moves: ['e2e4', 'e7e5'], start_fen: DEFAULT_POSITION, white: 'Alice', black: 'Bob',
    source: 'pgn', pgn: '1. e4 e5 *', white_elo: null, black_elo: null, user_color: null, played_at: null,
    opening: null, plies: 2, review: status, result: '*', time_class: null,
  })
  const poll = vi.spyOn(api, 'getReview').mockResolvedValue({ ...status, ...saved, moves: [], accuracy: null })
  vi.useFakeTimers()
  const request = vi.spyOn(api, 'reviewGame').mockResolvedValue(status)
  try {
    await act(async () => root.render(<GamePlayer api={api} id="a" active settings={DEFAULT_SETTINGS}
      options={{ depth: 10, rules: 'chesscom' }} change={vi.fn()} back={vi.fn()} onAnalyze={vi.fn()}/>))
    const controls = container.querySelector('.review-controls')!
    expect([...controls.querySelectorAll('select:disabled')].map(s => (s as HTMLSelectElement).value))
      .toEqual(['18', 'lichess'])
    expect(request).not.toHaveBeenCalled()
    await act(async () => controls.querySelector('button')!.click())
    expect(request).toHaveBeenCalledWith('a', saved)
    expect(container.querySelector('progress')?.value).toBe(0.5)

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })) })
    expect(container.querySelector('.move-list [aria-current=true]')?.textContent).toContain('e4')
    poll.mockResolvedValue({ ...saved, status: 'done', progress: 1, accuracy: null,
      moves: [{ ply: 1, uci: 'e2e4', san: 'e4', best: 'd2d4', label: 'mistake',
        before: { cp: 10, mate: null }, after: { cp: -100, mate: null } }] })
    await act(async () => { await vi.advanceTimersByTimeAsync(1250) })
    expect(container.textContent).toContain('Try d4')
    expect(container.querySelector('.move-list [aria-current=true]')?.textContent).toContain('e4')
    expect(container.querySelector('.review-summary')).toBeNull()
  } finally {
    vi.useRealTimers()
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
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
  const evaluate = vi.spyOn(api, 'evaluate').mockImplementation(async ({ fen, depth }) => ({
    fen, depth, lines: [{ score_cp: 30, mate: null,
      moves: ['d7d5','c2c4','e7e6','b1c3','g8f6','c1g5','f8e7','e2e3','e8g8','g1f3','b7b6'] }],
  }))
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
    const form = container.querySelector('form')!
    const opponent = form.querySelector<HTMLInputElement>('details input')!
    const color = form.querySelector<HTMLSelectElement>('details select')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(opponent, ' Bob ')
      opponent.dispatchEvent(new Event('input', { bubbles: true }))
      color.value = 'black'
      color.dispatchEvent(new Event('change', { bubbles: true }))
    })
    request.mockResolvedValueOnce({ imported: 0, skipped: 0, games: [] })
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ opponent: 'Bob', color: 'black' }))
    expect(container.textContent).toContain('No matching games found for Alice on Chess.com')
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await click('Open game')
    await click('Review game')
    expect(api.reviewGame).toHaveBeenCalledWith(game.id, expect.objectContaining({ rules: 'lichess' }))
    expect(container.querySelector('.review-summary')).not.toBeNull()
    expect(container.querySelector('.move-list')).toBeNull()
    await click('Jump to ply 1')
    expect(container.querySelector('.review-summary')).toBeNull()
    expect(container.querySelector('.move-list [aria-current=true]')?.textContent).toContain('e4')
    expect(container.querySelector('.player time')?.textContent).toBe('09:59')
    expect(container.querySelectorAll('.motif-fork path').length).toBeGreaterThanOrEqual(2)
    expect(container.querySelector('.move-flash')).toBeNull()
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-valuetext')).toBe('-1.00')
    await click('Previous move')
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-valuetext')).toBe('0.10')
    await click('Next move')
    expect(container.querySelector('.move-flash')).not.toBeNull()
    await act(async () => root.render(<GamesPage api={api} settings={{ ...settings, moveAnimations: false }} onAnalyze={open}/>))
    expect(container.querySelector('.move-flash')).toBeNull()
    expect(container.querySelector('.board-badge')?.textContent).toBe('?')
    expect(container.querySelector('.game-feedback')?.textContent).toContain('mistake')
    vi.useFakeTimers()
    await click('Try d4')
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-busy')).toBe('true')
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    expect(container.querySelectorAll('[aria-label="Stockfish continuation"] button')).toHaveLength(10)
    expect(container.querySelector('.review-motifs, .player time')).toBeNull()
    expect(container.querySelector('.board-badge')).toBeNull()
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-valuetext')).toBe('0.30')
    await click('2. c4')
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-busy')).toBe('true')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })) })
    expect(container.querySelector('.try-line [aria-current=true]')?.textContent).toContain('d5')
    await click('Analyze position')
    const branch = reviewTree(open.mock.lastCall![0])
    expect(branch.tree.nodes[branch.id].san).toBe('d5')
    expect(currentLine(branch.tree, branch.id).map(n => n.san)).toEqual(['d4', 'd5', 'c4'])
    const original = branch.tree.nodes[ROOT].children[0]
    expect(currentLine(branch.tree, original).map(n => n.san)).toEqual(['e4', 'e5'])
    expect(evaluate).toHaveBeenCalledTimes(1)
    evaluate.mockImplementationOnce(async ({ fen, depth }) => ({
      fen, depth, lines: [{ score_cp: -85, mate: null, moves: [] }],
    }))
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-valuetext')).toBe('-0.85')
    expect(container.querySelectorAll('[aria-label="Stockfish continuation"] button')).toHaveLength(10)
    await click('Flip board')
    expect(container.querySelector('.eval-bar--flipped')?.getAttribute('aria-valuetext')).toBe('-0.85')
    await click('Flip board')
    await act(async () => root.render(<GamesPage api={api} settings={{
      ...settings, engine: { ...settings.engine, enabled: false },
    }} onAnalyze={open}/>))
    expect(container.querySelector('.eval-bar')).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(150) })
    expect(evaluate).toHaveBeenCalledTimes(2)
    const press = async (key: string) => {
      await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key })) })
    }
    const currentMove = () => container.querySelector('.try-line [aria-current=true]')?.textContent
    await press('ArrowRight')
    expect(currentMove()).toContain('c4')
    expect(container.querySelector<HTMLButtonElement>('[aria-label="Next move"]')?.disabled).toBe(true)
    await press('ArrowRight')
    expect(currentMove()).toContain('c4')
    await press('End')
    expect(currentMove()).toContain('c4')
    await act(async () => root.render(<GamesPage api={api} settings={settings} onAnalyze={open}/>))
    await press('ArrowRight')
    expect(currentMove()).toContain('e6')
    await click('Return to game')
    expect(container.querySelector('.eval-bar')?.getAttribute('aria-valuetext')).toBe('-1.00')
    expect(container.querySelector('.game-feedback')?.textContent).toContain('mistake')
    await click('mistake · 1')
    expect(container.querySelector('.game-feedback')?.textContent).toContain('mistake')
    await click('Summary')
    expect(container.querySelector('.review-summary')).not.toBeNull()
    await click('Jump to ply 1')
    await click('Last move')
    expect(container.querySelector('[aria-label="black remaining time"]')?.textContent).toBe('00:09.5')
    await click('Analyze position')
    expect(open).toHaveBeenLastCalledWith({ startFen: game.start_fen, moves: game.moves, ply: 2, variation: [], cursor: 0 })
  } finally {
    vi.useRealTimers()
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
