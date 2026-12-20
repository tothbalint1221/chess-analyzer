import { useState, type CSSProperties } from 'react'
import { GitFork, Pin, TriangleAlert, Zap } from 'lucide-react'
import type { ReviewedMove, ReviewMotif } from '../api/GamesApiClient'
import type { Color } from '../api'
import type { Settings } from '../settings'
import { MoveBadge } from './MoveLabels'
import './moveEffects.css'

export function squareCenter(square: string, side: Color) {
  const x = square.charCodeAt(0) - 97
  const y = 8 - Number(square[1])
  return side === 'white' ? { x: x + .5, y: y + .5 } : { x: 7.5 - x, y: 7.5 - y }
}

const symbols = { threat: Zap, fork: GitFork, pin: Pin, hanging: TriangleAlert }

function Motif({ motif, orientation }: { motif: ReviewMotif; orientation: Color }) {
  const { kind, from, to } = motif
  const Icon = symbols[kind]
  // A pin runs through the pinned piece to its king.
  const targets = kind === 'pin' ? to.slice(-1) : to
  return <g className={'motif motif-' + kind}>
    <title>{kind + ' · ' + from + ' · ' + to.join(', ')}</title>
    {targets.map(target => {
      const start = squareCenter(kind === 'hanging' ? target : from, orientation)
      const end = squareCenter(kind === 'hanging' ? from : target, orientation)
      const dx = end.x - start.x
      const dy = end.y - start.y
      const length = Math.hypot(dx, dy)
      const angle = Math.atan2(dy, dx) * 180 / Math.PI
      return <g key={target}>
        <g transform={`translate(${start.x} ${start.y}) rotate(${angle})`} fill="currentColor">
          <path d={`M.23 -.045 H${length - .42} v-.11 L${length - .15} 0 l-.27 .155 v-.11 H.23 Z`}/>
        </g>
        <g transform={`translate(${start.x + dx / 2} ${start.y + dy / 2})`}>
          <circle r=".17" fill="currentColor"/>
          <Icon x={-.115} y={-.115} size={.23} color="#10141c" strokeWidth={2.6}/>
        </g>
      </g>
    })}
  </g>
}

const ANIMATED = ['brilliant', 'great', 'blunder', 'mistake', 'miss', 'inaccuracy']
const CAPTIONED = ['brilliant', 'great', 'blunder']
const SPARKS = 8

/** The last ply shown and whether it was reached by one step forward. The effects remount on every
 * ply, so this lives outside them; repeated renders of the same ply (React's strict mode) reuse it.
 * The start position shows no effects, so ply 1 counts as a step forward unless it came from ply 2. */
let last = { ply: -1, forward: false }
function steppedForward(ply: number) {
  if (ply !== last.ply) last = { ply, forward: ply === last.ply + 1 || (ply === 1 && last.ply !== 2) }
  return last.forward
}

export function MoveEffects({ move, orientation, settings }: {
  move: ReviewedMove; orientation: Color; settings: Settings
}) {
  const { x, y } = squareCenter(move.uci.slice(2, 4), orientation)
  const { label } = move
  const [forward] = useState(() => steppedForward(move.ply))
  // Only a single step forward plays the effect: not jumps, the slider or going back.
  const animate = settings.moveAnimations && forward && ANIMATED.includes(label)
  // The badge sits on the square's top right corner, kept inside the board.
  const badge = { left: Math.min(x + .32, 7.7) * 12.5 + '%', top: Math.max(y - .32, .3) * 12.5 + '%' }
  return <div className="move-effects" data-label={label} data-animate={animate}
    style={{ '--x': x * 12.5 + '%', '--y': y * 12.5 + '%' } as CSSProperties}>
    {animate && label !== 'inaccuracy' && <div className="move-flash" aria-hidden="true">
      {(label === 'brilliant' || label === 'great') && <i className="wave"/>}
      {label === 'brilliant' && <i className="wave second"/>}
      {label === 'blunder' && <i className="vignette"/>}
    </div>}
    {settings.showMoveLabels && !!move.motifs?.length &&
      <svg className="review-motifs" viewBox="0 0 8 8" role="img"
        aria-label={move.motifs.map(m => m.kind + ' ' + m.from + ' ' + m.to.join(' ')).join(', ')}>
        {move.motifs.map((m, i) => <Motif key={i} motif={m} orientation={orientation}/>)}
      </svg>}
    {settings.showMoveLabels && <span className="board-badge" style={badge}>
      {animate && label === 'brilliant' && <span className="sparks" aria-hidden="true">
        {Array.from({ length: SPARKS }, (_, i) =>
          <i key={i} style={{ '--angle': i * 360 / SPARKS + 'deg' } as CSSProperties}/>)}
      </span>}
      <MoveBadge label={label}/>
      {animate && CAPTIONED.includes(label) &&
        <span aria-hidden="true" className={x > 4.5 ? 'badge-title left' : 'badge-title'}>{label}</span>}
    </span>}
  </div>
}
