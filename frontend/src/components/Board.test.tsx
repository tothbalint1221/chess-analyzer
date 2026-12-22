import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings'
import { Board } from './Board'
import { BoardAnnotations, geometry } from './BoardAnnotations'
import type { Config } from '@lichess-org/chessground/config'

vi.mock(import('@lichess-org/chessground'), async original => {
  const library = await original()
  return { ...library, Chessground: (element: HTMLElement, config?: Config) =>
    library.Chessground(element, { ...config, trustAllEvents: true }) }
})

function mouse(target: Element, type: string, button: number, x: number, y: number, keys: MouseEventInit = {}) {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button,
    clientX: x, clientY: y, ...keys }))
}

test('changing ink replaces a mark, repeating it erases it and flipping preserves the square', () => {
  const model = new BoardAnnotations()
  const mark = { from: 6, to: 21, ink: 'blue' as const }
  expect(model.preview(mark)).toEqual([mark])
  expect(model.current).toHaveLength(0)
  model.toggle({ ...mark, ink: 'green' })
  expect(model.toggle(mark)).toEqual([mark])
  expect(geometry(mark, 'black')).toEqual({ x: 1, y: 7, dx: 1, dy: -2, corner: { x: 1, y: 5 } })
  expect(model.toggle(mark)).toHaveLength(0)
})

test('manual marks preview immediately, follow flips and clear independently of hints', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  const render = (orientation: 'white' | 'black') => act(async () => {
    root.render(<Board orientation={orientation} settings={DEFAULT_SETTINGS} highlightPiece="a1"/>)
  })
  try {
    await render('white')
    const board = host.querySelector<HTMLElement>('.board')!
    board.setPointerCapture = vi.fn()
    const pointer = (type: string, x: number, y: number, button = 2) => act(async () => {
      board.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button,
        clientX: x, clientY: y, altKey: true }), { pointerId: 1 }))
    })
    await pointer('pointerdown', 25, 25)
    expect(host.querySelector('.board-annotations rect.blue')).not.toBeNull()
    await pointer('pointermove', 75, 125)
    const arrow = () => host.querySelector('.board-annotations path.blue')
    expect(arrow()?.getAttribute('transform')).toContain('matrix(0 1 1 0')
    await pointer('pointerup', 75, 125)
    await render('black')
    expect(arrow()?.getAttribute('transform')).toContain('matrix(0 -1 -1 0')
    await pointer('pointerdown', 75, 75, 0)
    expect(arrow()).toBeNull()
    await new Promise(resolve => requestAnimationFrame(resolve))
    expect(host.querySelectorAll('.cg-shapes circle')).toHaveLength(1)
  } finally {
    await act(async () => root.unmount())
    bounds.mockRestore()
    host.remove()
    vi.unstubAllGlobals()
  }
})
test('the board waits for a promotion choice and sends the selected UCI suffix', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const play = vi.fn()
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  try {
    await act(async () => root.render(<Board orientation="black" settings={DEFAULT_SETTINGS}
      fen="7k/8/8/8/8/8/1p6/7K b - - 0 1" onMove={play}/>))
    const target = host.querySelector('cg-board')!
    await act(async () => {
      for (const y of [75, 25]) {
        mouse(target, 'mousedown', 0, 325, y)
        mouse(target, 'mouseup', 0, 325, y)
      }
      await new Promise(resolve => setTimeout(resolve, 30))
    })
    expect(play).not.toHaveBeenCalled()
    const knight = host.querySelector<HTMLButtonElement>('[aria-label="Promote to knight"]')!
    expect(knight).toBeTruthy()
    await act(async () => knight.click())
    expect(play).toHaveBeenCalledExactlyOnceWith('b2b1n', expect.any(Number))
  } finally {
    await act(async () => root.unmount())
    bounds.mockRestore()
    host.remove()
    vi.unstubAllGlobals()
  }
})
