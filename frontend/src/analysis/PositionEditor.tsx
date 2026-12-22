import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownUp, ArrowLeft, Eraser, RotateCcw, Trash2 } from 'lucide-react'
import { DEFAULT_POSITION } from 'chess.js'
import { createGround } from '../components/createGround'
import { AnnotationLayer } from '../components/AnnotationLayer'
import { read, write } from '@lichess-org/chessground/fen'
import type { Color, Key, Piece } from '@lichess-org/chessground/types'
import { classicPieces } from '../components/classicPieces'

type Tool = Piece | 'erase'
const roles = ['pawn', 'bishop', 'knight', 'rook', 'queen', 'king'] as const
const castles = [
  ['K', 'white', 'e1', 'h1'], ['Q', 'white', 'e1', 'a1'],
  ['k', 'black', 'e8', 'h8'], ['q', 'black', 'e8', 'a8'],
] as const

function possible(placement: string) {
  const pieces = read(placement)
  return castles.filter(([, color, king, rook]) =>
    pieces.get(king)?.role === 'king' && pieces.get(king)?.color === color &&
    pieces.get(rook)?.role === 'rook' && pieces.get(rook)?.color === color
  ).map(([flag]) => flag)
}

interface Props {
  initial: string
  orientation: Color
  coordinates: boolean
  flip: () => void
  back: () => void
  load: (text: string) => void
  busy: boolean
  error: string
}

/** Unlike the play board, this board accepts incomplete positions until Load. */
export function PositionEditor({ initial, orientation, coordinates, flip, back, load, busy, error }: Props) {
  const [fen, setFen] = useState(initial)
  const [override, setOverride] = useState<string>()
  const [tool, select] = useState<Tool>()
  const element = useRef<HTMLDivElement>(null)
  const ground = useRef<ReturnType<typeof createGround> | null>(null)
  const [placement, turn, rights, , , number] = fen.split(' ')
  const allowed = possible(placement)

  function replace(next: string) {
    setFen(next)
    setOverride(undefined)
  }

  function editBoard(next: string) {
    setFen(previous => {
      const [, side, flags, , , full] = previous.split(' ')
      const valid = possible(next).filter(flag => flags.includes(flag)).join('')
      return [next, side, valid || '-', '-', 0, full].join(' ')
    })
    setOverride(undefined)
  }

  useLayoutEffect(() => {
    const board = createGround(element.current!, {
      movable: { free: true, color: 'both' },
      autoCastle: false, draggable: { deleteOnDropOff: true },
      animation: { enabled: false },
      premovable: { enabled: false }, highlight: { lastMove: false },
      events: { change: () => editBoard(board.getFen()) },
      coordinates,
    })
    ground.current = board
    return () => board.destroy()
  }, [coordinates])

  useLayoutEffect(() => {
    ground.current?.set({ fen: placement, orientation })
  }, [placement, orientation, coordinates])

  function paint(x: number, y: number, brush: Tool) {
    ground.current?.state.dom.bounds.clear()
    const square: Key | undefined = ground.current?.getKeyAtDomPos([x, y])
    if (!square) return
    const pieces = read(placement)
    if (brush === 'erase') pieces.delete(square)
    else pieces.set(square, brush)
    editBoard(write(pieces))
  }

  return <>
    <div className="analysis__board setup-board" data-brush={!!tool}
      onMouseDownCapture={event => {
        if (event.button === 0 && tool) event.stopPropagation()
      }}
      onTouchStartCapture={event => { if (tool) event.stopPropagation() }}
      onClick={event => {
        if (tool && !busy) {
          paint(event.clientX, event.clientY, tool)
        }
      }}>
      <div className="board" ref={element} style={classicPieces} data-coordinates={coordinates}/>
      <AnnotationLayer key={fen} board={element} orientation={orientation}/>
      {busy && <div className="setup-brush"/>}
    </div>
    <aside className="analysis__panel card">
      <fieldset disabled={busy} className="analysis-menu">
        <button className="back" onClick={back}><ArrowLeft size={17}/> Back</button>
        <h2>Set up position</h2>
        <div className="setup-pieces" style={classicPieces}>
          {(['black', 'white'] as const).map(color => roles.map(role => {
            const selected = tool && tool !== 'erase' && tool.color === color && tool.role === role
            return <button key={color + role} aria-label={color + ' ' + role} aria-pressed={!!selected}
              onClick={() => select(selected ? undefined : { color, role })}
              style={{ backgroundImage: 'var(--' + color + '-' + role + ')' }}/>
          }))}
        </div>
        <small>{tool ? 'Click a square to apply. Select the same tool to stop.' : 'Drag pieces off the board to remove them. Right-click to mark a square or drag to draw an arrow.'}</small>
        <div className="setup-tools">
          <select aria-label="Side to move" value={turn}
            onChange={event => replace([placement, event.target.value, rights, '-', 0, number].join(' '))}>
            <option value="w">White to move</option><option value="b">Black to move</option>
          </select>
          <button title="Erase pieces" aria-label="Erase pieces" aria-pressed={tool === 'erase'}
            onClick={() => select(tool === 'erase' ? undefined : 'erase')}><Eraser/></button>
          <button title="Flip board" aria-label="Flip board" onClick={flip}><ArrowDownUp/></button>
          <button title="Starting position" aria-label="Starting position" onClick={() => { replace(DEFAULT_POSITION); select(undefined) }}><RotateCcw/></button>
          <button title="Clear board" aria-label="Clear board" onClick={() => { replace('8/8/8/8/8/8/8/8 w - - 0 1'); select(undefined) }}><Trash2/></button>
        </div>
        <div className="setup-castles">{castles.map(([flag, color, , rook]) =>
          <label key={flag}><input type="checkbox" checked={rights.includes(flag)} disabled={!allowed.includes(flag)}
            onChange={event => {
              const flags = allowed.filter(f => f === flag ? event.target.checked : rights.includes(f))
              replace([placement, turn, flags.join('') || '-', '-', 0, number].join(' '))
            }}/>{color} {rook[0] === 'h' ? 'O-O' : 'O-O-O'}</label>)}</div>
        <label>FEN or PGN<textarea value={override ?? fen} onChange={event => setOverride(event.target.value)}/></label>
        {error && <span role="alert">{error}</span>}
        <button className="primary" disabled={!(override ?? fen).trim()} onClick={() => load(override ?? fen)}>{busy ? 'Loading…' : 'Load'}</button>
      </fieldset>
    </aside>
  </>
}
