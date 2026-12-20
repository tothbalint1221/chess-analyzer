import { ArrowLeftRight, Lightbulb } from 'lucide-react'
import type { ReviewedMove } from '../api/GamesApiClient'
import { advance, type Position } from './review'

export function hasIdeaBadge(move?: ReviewedMove) {
  return move?.idea?.kind === 'transposition' && ['best', 'excellent', 'good'].includes(move.label)
}

function notation(move: Position) {
  return move.number + (move.turn === 'w' ? '.' : '...') + move.san
}

function sequence(first: Position, second: Position, third: Position) {
  return [notation(first), second.turn === 'w' ? notation(second) : second.san,
    third.turn === 'w' ? notation(third) : third.san].join(' ')
}

export function MoveOrder({ move, positions }: { move: ReviewedMove; positions: Position[] }) {
  const { idea, ply } = move
  if (idea?.kind !== 'transposition' || !positions[idea.completed]) return null
  const played = positions[ply]
  const reply = positions[ply + 1]
  const first = advance(positions[ply - 1].fen, idea.better)
  const middle = advance(first.fen, reply.uci)
  const last = advance(middle.fen, move.uci)
  const alternative = idea.reply && advance(played.fen, idea.reply)
  const Icon = hasIdeaBadge(move) ? Lightbulb : ArrowLeftRight
  return <div className="move-order">
    <Icon size={18} aria-hidden="true"/>
    <div>
      <strong>Move order</strong>
      <p>With the same reply, both lines reach the same position.</p>
      <p>Played · {sequence(played, reply, positions[idea.completed])}</p>
      <p className="move-order__line">Stockfish preferred {notation(first)} first · {sequence(first, middle, last)}</p>
      {alternative && <p>After {notation(played)}, Stockfish suggested <strong>{notation(alternative)}</strong> instead of {reply.san}.</p>}
    </div>
  </div>
}
