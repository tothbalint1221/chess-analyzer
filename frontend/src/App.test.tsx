import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { App } from './App'
import { MoveTable } from './components/MoveTable'
import { Chess } from 'chess.js'

test('a black-to-move FEN keeps move numbers, columns and SAN when selecting a move', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  const select = vi.fn()
  try {
    await act(async () => root.render(<MoveTable startFen="7k/8/8/8/8/8/8/K7 b - - 0 23"
      moves={['Kg7', 'Kb2']} ply={1} onSelect={select}/>))
    const rows = container.querySelectorAll('li')
    expect(rows[0].children[1].textContent).toBe('')
    expect(rows[0].textContent).toBe('23.Kg7')
    expect(rows[1].textContent).toBe('24.Kb2')
    rows[1].querySelector('button')!.click()
    expect(select).toHaveBeenCalledWith(2)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

test('the chosen side survives a trip to settings and back', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('fetch', async () => Response.json([]))
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    const trainer = [...container.querySelectorAll<HTMLButtonElement>('#sections button')]
      .find(button => button.textContent === 'Openings')!
    await act(async () => trainer.click())
    expect(container.querySelector('.workspace .board.orientation-white')).toBeTruthy()
    const black = container.querySelectorAll<HTMLButtonElement>('.picker__color')[1]
    await act(async () => black.click())
    const settings = container.querySelector<HTMLButtonElement>('.settings-link')!
    await act(async () => settings.click())
    expect(container.querySelector('.preview .board')).toBeTruthy()
    expect(container.querySelector('.table .board')).toBeNull()
    await act(async () => trainer.click())
    expect(container.querySelector('.workspace .board.orientation-black')).toBeTruthy()
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

test('playing black waits 450 ms before showing the opening bot move', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('scrollTo', vi.fn())
  const line = { id: 'advance', name: 'Advance', moves: 1, variation: 'Advance', pgn: '1. e4', uci: ['e2e4'], variation_ply: 1 }
  const catalog = [{ id: 'french', name: 'French Defense', lines: [line] }]
  const session = { session_id: 'test', fen: new Chess().move('e4').after, bot_move: 'e2e4', done: true }
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/engine')) return Response.json({ available: false })
    if (url.includes('/explorer/masters?')) return Response.json({ reason: 'no_token' }, { status: 503 })
    return Response.json(url.endsWith('/openings') ? catalog : url.endsWith('/french') ? catalog[0] : session)
  })
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    await act(async () => container.querySelectorAll<HTMLButtonElement>('.picker__color')[1].click())
    await act(async () => container.querySelector<HTMLButtonElement>('.picker__start')!.click())
    await act(async () => { vi.advanceTimersByTime(449) })
    expect(container.textContent).toContain('Bot to move')
    expect(container.textContent).not.toContain('Retry line')
    await act(async () => { vi.advanceTimersByTime(1) })
    expect(container.textContent).toContain('e4')
    expect(container.textContent).toContain('Retry line')
    await act(async () => container.querySelector<HTMLButtonElement>('.analyze-position')!.click())
    expect(container.querySelector('.move[aria-current="true"]')?.textContent).toBe('e4')
    const trainer = [...container.querySelectorAll<HTMLButtonElement>('#sections button')]
      .find(button => button.textContent === 'Openings')!
    await act(async () => trainer.click())
    expect(container.querySelector('.training')?.textContent).toContain('Retry line')
    const options = container.querySelectorAll<HTMLButtonElement>('.practice-options button')
    expect([...options].map(button => button.textContent)).toEqual(['Lichess Masters'])
    await act(async () => options[0].click())
    expect(container.querySelector('.continue-session .notice')?.textContent).toContain('needs a token')
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})

test('clicking a Stockfish move stops there and B returns to the original position', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const line = { moves: ['e2e4', 'e7e5', 'g1f3', 'd8e7', 'f1c4'], score_cp: 20, mate: null }
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('/analysis/evaluate')
    ? { fen: new Chess().fen(), lines: [line], depth: 10 } : []))
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    const start = [...container.querySelectorAll<HTMLButtonElement>('.analysis-action')]
      .find(button => button.textContent?.startsWith('New analysis'))!
    await act(async () => start.click())
    const slots = container.querySelectorAll('.engine-line').length
    expect(slots).toBeGreaterThan(0)
    await act(async () => { vi.advanceTimersByTime(150) })
    expect(container.querySelectorAll('.engine-line')).toHaveLength(slots)
    const moves = container.querySelectorAll<HTMLButtonElement>('.engine-line button')
    expect(moves[3].textContent).toBe('Qe7')
    await act(async () => moves[3].click())
    expect(container.querySelectorAll('.engine-line[aria-hidden=true]')).toHaveLength(slots)
    expect(container.querySelector('.engine-line button')).toBeNull()
    expect([...container.querySelectorAll('.move')].map(move => move.textContent)).toEqual(['e4', 'e5', 'Nf3', 'Qe7'])
    expect(container.querySelector('.move[aria-current="true"]')?.textContent).toBe('Qe7')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' })) })
    expect(container.querySelector('.move[aria-current="true"]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})

test('editing a PGN side line preserves its moves, comment and cursor', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const fen = new Chess().fen()
  const pgn = '1. e4 (1. d4 {Queen pawn} d5) e5'
  const move = (uci: string) => ({ uci, variations: [], comment: null })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!url.endsWith('/analysis/pgn')) return Response.json([])
    const { text } = JSON.parse(String(init.body))
    if (text.startsWith('8/8/8/')) return Response.json({ detail: 'Illegal position' }, { status: 422 })
    const moves = text === pgn ? [
      { ...move('e2e4'), variations: [[{ ...move('d2d4'), comment: 'Queen pawn' }, move('d7d5')]] },
      move('e7e5'),
    ] : []
    return Response.json({ start_fen: fen, moves, headers: {}, has_more: false })
  })
  const container = document.createElement('div')
  const root = createRoot(container)
  const click = async (label: string) => act(async () => {
    const buttons = [...container.querySelectorAll('button')]
    buttons.find(b => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)!.click()
  })
  try {
    await act(async () => root.render(<App/>))
    const field = container.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, pgn)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('Load')
    await click('d4')
    // Chessground redraws on the next frame and recycles hidden square elements.
    const highlights = () => [...container.querySelectorAll<HTMLElement>('.analysis .last-move')]
      .filter(square => square.style.display !== 'none')
    await vi.waitFor(() => expect(highlights()).toHaveLength(2))
    await click('Openings')
    await click('Analysis')
    expect(container.querySelector('.analysis-menu')).not.toBeNull()
    await vi.waitFor(() => expect(highlights()).toHaveLength(0))
    await click('Resume analysis')
    expect(container.querySelector('.move[aria-current=true]')?.textContent).toBe('d4')
    await click('Back')
    expect(container.querySelector('.analysis-menu')?.textContent).toContain('New analysis')
    await click('Resume analysis')
    expect(container.querySelector('.move[aria-current=true]')?.textContent).toBe('d4')
    await click('Set up position')
    expect(container.querySelector('textarea')!.value).toContain('3P4')
    await click('Clear board')
    await click('Load')
    expect(container.querySelector('.analysis-menu [role=alert]')?.textContent).toBe('Illegal position')
    await click('Starting position')
    await click('Load')
    const branch = container.querySelector<HTMLSelectElement>('[aria-label="Analysis branch"]')!
    expect(branch.value).toBe('1')
    await act(async () => {
      branch.value = '0'
      branch.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelector('.move[aria-current=true]')?.textContent).toBe('d4')
    expect(container.querySelector('.analysis-comment')?.textContent).toBe('Queen pawn')
    expect(container.querySelector('.move-list')?.textContent).toContain('d5')
    await click('Save analysis')
    const name = container.querySelector<HTMLInputElement>('[aria-label="Analysis name"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'My study')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      container.querySelector('.saved-analyses form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await click('New analysis')
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>('.analysis-action')]
      .find(button => button.textContent?.startsWith('Saved analyses'))!.click())
    await click('Open My study')
    expect(container.querySelector('[aria-label="Analysis branch"]')?.children).toHaveLength(2)
    expect(container.querySelector('.move[aria-current=true]')?.textContent).toBe('d4')
    expect(container.querySelector('.analysis-comment')?.textContent).toBe('Queen pawn')
    await click('e4')
    expect(container.querySelector('.move-list')?.textContent).toContain('e5')
  } finally {
    localStorage.removeItem('chess-analyzer.analyses.v1')
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
