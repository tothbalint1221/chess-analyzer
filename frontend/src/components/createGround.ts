import { Chessground } from '@lichess-org/chessground'
import type { Config } from '@lichess-org/chessground/config'

/** Chessground handles moves and automatic hints. AnnotationLayer owns manual drawing. */
export function createGround(element: HTMLElement, config: Config) {
  const board = Chessground(element, {
    ...config,
    disableContextMenu: true,
    drawable: { ...config.drawable, enabled: false },
  })
  // Sidebar changes can move a board without resizing it.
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
