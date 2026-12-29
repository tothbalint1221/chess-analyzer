import { createContext, useContext, useRef } from 'react'

export const BoardWidth = createContext<((value: number) => void) | undefined>(undefined)

const MIN_WIDTH = 260
const WIDTH_KEY = 'chess-analyzer.boardWidth'

export function savedWidth() {
  try {
    const value = Number(localStorage.getItem(WIDTH_KEY))
    if (Number.isFinite(value) && value >= MIN_WIDTH) return value
  } catch { /* The board still works without local storage. */ }
}

export function BoardResize() {
  const update = useContext(BoardWidth)
  const drag = useRef<{ x: number; y: number; width: number } | null>(null)
  if (!update) return null

  function resize(handle: HTMLElement, value: number) {
    const workspace = handle.closest<HTMLElement>('.workspace, .game-replay')
    if (!workspace) return
    const style = getComputedStyle(workspace)
    const room = workspace.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.columnGap) - 330
    update?.(Math.round(Math.max(MIN_WIDTH, Math.min(value, room, window.innerHeight * 0.9))))
  }

  function remember(handle: HTMLElement) {
    const width = handle.parentElement!.getBoundingClientRect().width
    try { localStorage.setItem(WIDTH_KEY, String(Math.round(width))) } catch { /* session only */ }
  }

  return <button type="button" className="resize-board" title="Drag to resize board" aria-label="Resize board"
    onPointerDown={event => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { x: event.clientX, y: event.clientY, width: event.currentTarget.parentElement!.clientWidth }
    }}
    onPointerMove={event => {
      const start = drag.current
      if (!start) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      resize(event.currentTarget, start.width + (Math.abs(dx) > Math.abs(dy) ? dx : dy))
    }}
    onLostPointerCapture={event => { drag.current = null; remember(event.currentTarget) }}
    onKeyDown={event => {
      if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      const delta = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 24 : -24
      resize(event.currentTarget, event.currentTarget.parentElement!.clientWidth + delta)
    }}
    onKeyUp={event => { if (event.key.startsWith('Arrow')) remember(event.currentTarget) }}
  />
}
