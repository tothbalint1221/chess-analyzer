import type { Color } from '../api'
import { classicPieces } from './classicPieces'
import './material.css'

const roles: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }
const points: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

/** Count only losses on the opponent's side. A promoted pawn is not a capture. */
export function material(start: string, path: readonly { fen: string; san: string }[]) {
  const captured: Record<Color, string[]> = { white: [], black: [] }
  let previous = start.split(' ')[0]
  for (const { fen, san } of path) {
    const [board, turn] = fen.split(' ')
    if (san.includes('x')) {
      for (const type of Object.keys(roles)) {
        const piece = turn === 'w' ? type.toUpperCase() : type
        if (previous.split(piece).length > board.split(piece).length) {
          captured[turn === 'w' ? 'black' : 'white'].push(type)
          break
        }
      }
    }
    previous = board
  }
  let balance = 0
  for (const piece of previous) {
    const type = piece.toLowerCase()
    balance += (piece === type ? -1 : 1) * (points[type] ?? 0)
  }
  return { captured, balance }
}

export function Material({ data, side }: { data: ReturnType<typeof material>; side: Color }) {
  const pieces = data.captured[side]
  const lead = side === 'white' ? data.balance : -data.balance
  if (!pieces.length && lead <= 0) return null
  const label = [side, pieces.length ? 'captured ' + pieces.map(p => roles[p]).join(', ') : '',
    lead > 0 ? '+' + lead : ''].filter(Boolean).join(' ')
  return <div className="material" data-side={side} role="img" aria-label={label} title={label} style={classicPieces}>
    {Object.keys(roles).map(type => {
      const count = pieces.filter(p => p === type).length
      return count ? <div key={type}><i style={{ maskImage: 'var(--white-' + roles[type] + ')' }}/>
        {count > 1 && <b>{count}</b>}
      </div> : null
    })}
    {lead > 0 && <strong>+{lead}</strong>}
  </div>
}
