import { useId } from 'react'
import { whiteShare } from '../analysis'
import type { ReviewedMove, ReviewScore } from '../api/GamesApiClient'
import { MoveBadge } from './MoveLabels'
import { score, type Position } from './review'

function height(value: ReviewScore, whiteMoved: boolean) {
  const share = value.mate === 0 ? (whiteMoved ? 100 : 0)
    : whiteShare({ score_cp: value.cp, mate: value.mate })
  return 83 - .66 * share
}

export function ReviewGraph({ moves, positions, ply, go }: {
  moves: ReviewedMove[]
  positions: Position[]
  ply: number
  go: (ply: number) => void
}) {
  const gradient = useId()
  if (!moves.length) return null
  const x = (n: number) => 4 + 92 * n / moves.length
  const y = (m: ReviewedMove) => height(m.after, positions[m.ply]?.turn === 'w')
  const index = Math.min(ply, moves.length)
  const points = [x(0) + ',' + height(moves[0].before, positions[0].turn === 'b'),
    ...moves.map(m => x(m.ply) + ',' + y(m))].join(' ')
  // Keep the most important labels legible, even in a cluster of consecutive errors.
  const markers: ReviewedMove[] = []
  for (const label of ['brilliant', 'blunder', 'miss', 'great', 'mistake']) {
    for (const m of moves) {
      if (m.label === label && !markers.some(other => Math.abs(x(m.ply) - x(other.ply)) < 10 &&
        Math.abs(y(m) - y(other)) < 29)) markers.push(m)
    }
  }
  return <div className="review-graph">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".33"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
      </linearGradient></defs>
      <polygon points={points + ' 96,100 4,100'} fill={'url(#' + gradient + ')'}/>
      <path d="M4 50 H96" stroke="var(--muted)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity=".45"/>
      <polyline points={points} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </svg>
    <i style={{ left: x(index) + '%' }}/>
    <input type="range" min={0} max={moves.length} value={index} aria-label="Evaluation by move"
      aria-valuetext={index ? moves[index - 1].san + ' ' + score(moves[index - 1].after) : 'Starting position'}
      onChange={event => go(Number(event.target.value))}/>
    {markers.sort((a, b) => a.ply - b.ply).map(m => <button key={m.ply} onClick={() => go(m.ply)}
      aria-label={'Jump to ply ' + m.ply} title={m.san + ' · ' + m.label + ' · ' + score(m.after)}
      style={{ left: x(m.ply) + '%', top: y(m) + '%' }}><MoveBadge label={m.label}/></button>)}
  </div>
}
