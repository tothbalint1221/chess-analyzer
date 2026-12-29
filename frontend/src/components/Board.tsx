import { BoardResize } from './BoardResize'
import { useLayoutEffect, useRef, useState } from 'react'
import { createGround } from './createGround'
import { AnnotationLayer } from './AnnotationLayer'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.brown.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'

import type { Settings } from '../settings'
import { classicPieces } from './classicPieces'
import { PromotionMenu } from './PromotionMenu'

interface BoardProps {
  resizable?: boolean
  settings: Settings
  hint?: string
  highlightPiece?: Key
  fen?: string
  orientation: 'white' | 'black'
  lastMove?: string
  onMove?: (uci: string, animationEnd: number) => void
}

export function Board({ resizable = true, settings, hint, highlightPiece, fen = DEFAULT_POSITION, orientation, lastMove, onMove }: BoardProps) {
  const element = useRef<HTMLDivElement>(null)
  const ground = useRef<ReturnType<typeof createGround> | null>(null)
  const [promotion, setPromotion] = useState<string>()

  useLayoutEffect(() => {
    setPromotion(undefined)
  }, [fen, orientation, !!onMove])

  useLayoutEffect(() => {
    const board = createGround(element.current!, {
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
    const promotions = new Set<string>()
    if (onMove) {
      for (const { from, to, promotion } of position.moves({ verbose: true })) {
        if (promotion) promotions.add(from + to)
        const squares = dests.get(from) ?? []
        if (!squares.includes(to)) dests.set(from, [...squares, to])
      }
    }
    const board = ground.current!
    board.set({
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
            if (promotions.has(from + to)) {
              setPromotion(from + to)
              return
            }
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
  }, [settings, hint, highlightPiece, fen, orientation, lastMove, onMove, promotion])

  return <div className="board-shell" style={classicPieces}>
    <div ref={element} className="board" data-coordinates={settings.coordinates} aria-label="Chessboard" />
    {resizable && <BoardResize/>}
    <AnnotationLayer key={fen} board={element} orientation={orientation}/>
    {promotion && onMove && <PromotionMenu move={promotion} orientation={orientation}
      close={piece => {
        setPromotion(undefined)
        if (piece) onMove(promotion + piece, performance.now())
      }}/>}
  </div>
}
