import { Chessground } from '@lichess-org/chessground'
import type { Config } from '@lichess-org/chessground/config'

/** Sidebar and panel changes can move a board without resizing it. Chessground
 * caches its rectangle, so invalidate it before it handles mouse or touch input. */
export function createGround(element: HTMLElement, config: Config) {
  const board = Chessground(element, config)
  const refresh = () => board.state.dom.bounds.clear()
  element.addEventListener('pointerdown', refresh, true)
  const destroy = board.destroy
  return {
    ...board,
    destroy() {
      element.removeEventListener('pointerdown', refresh, true)
      destroy()
    },
  }
}
