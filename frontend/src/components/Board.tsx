import { useLayoutEffect, useRef } from 'react'
import { createGround } from './createGround'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.brown.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'

import type { Settings } from '../settings'
import { classicPieces } from './classicPieces'

interface BoardProps {
  settings: Settings
  hint?: string
  highlightPiece?: Key
  fen?: string
  orientation: 'white' | 'black'
  lastMove?: string
  onMove?: (uci: string, animationEnd: number) => void
}

export function Board({ settings, hint, highlightPiece, fen = DEFAULT_POSITION, orientation, lastMove, onMove }: BoardProps) {
  const element = useRef<HTMLDivElement>(null)
  const ground = useRef<ReturnType<typeof createGround> | null>(null)

  useLayoutEffect(() => {
    const board = createGround(element.current!, {
      drawable: { enabled: false },
      premovable: { enabled: false },
      movable: { free: false, showDests: true },
    })
    board.state.drawable.brushes.hint = {
      key: 'hint', color: settings.accent, opacity: 0.88, lineWidth: 10,
    }
    ground.current = board
    return () => board.destroy()
  }, [settings.accent])

  useLayoutEffect(() => {
    const position = new Chess(fen)
    const turn = position.turn() === 'w' ? 'white' : 'black'
    const dests = new Map<Key, Key[]>()
    if (onMove) {
      for (const { from, to } of position.moves({ verbose: true })) {
        dests.set(from, [...(dests.get(from) ?? []), to])
      }
    }
    ground.current!.set({
      fen,
      animation: { enabled: settings.movement === 'slide', duration: 220 },
      highlight: { lastMove: settings.highlights, check: settings.highlights },
      drawable: {
        autoShapes: highlightPiece ? [{ orig: highlightPiece, brush: 'hint' }] : hint && settings.arrows ? [{
          orig: hint.slice(0, 2) as Key, dest: hint.slice(2, 4) as Key, brush: 'hint',
        }] : [],
      },
      orientation,
      turnColor: turn,
      check: position.inCheck(),
      lastMove: lastMove ? [lastMove.slice(0, 2) as Key, lastMove.slice(2, 4) as Key] : undefined,
      movable: {
        color: onMove ? turn : undefined,
        dests,
        events: {
          after: (from, to) => {
            const animation = ground.current?.state.animation
            // Dragging finishes at drop. Click-to-move may still be sliding.
            const end = animation?.current
              ? animation.current.start + animation.duration
              : performance.now()
            onMove?.(from + to, end)
          },
        },
      },
    })
  }, [settings, hint, highlightPiece, fen, orientation, lastMove, onMove])

  return <div ref={element} style={classicPieces} className="board" data-coordinates={settings.coordinates} aria-label="Chessboard" />
}
