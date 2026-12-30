import { useLayoutEffect, useRef } from 'react'
import { formatScore } from '../analysis'
import type { ReviewBranch } from './useReviewLine'
import './tryLine.css'

export function TryLine({ branch, seek, close, enabled }: {
  branch: ReviewBranch; seek: (step: number) => void; close: () => void; enabled: boolean
}) {
  const { moves, cursor, played, ready, line, error } = branch
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const current = panel.current?.querySelector<HTMLElement>('[aria-current=true]')
    if (!current) return
    const row = current.parentElement!
    const area = current.getBoundingClientRect()
    const bounds = row.getBoundingClientRect()
    if (area.left < bounds.left) row.scrollLeft += area.left - bounds.left
    if (area.right > bounds.right) row.scrollLeft += area.right - bounds.right
    const context = panel.current?.closest<HTMLElement>('.review-context')
    if (!context) return
    const frame = context.getBoundingClientRect()
    if (area.top < frame.top) context.scrollTop += area.top - frame.top
    if (area.bottom > frame.bottom) context.scrollTop += area.bottom - frame.bottom
  }, [cursor, moves])
  function buttons(start: number, end: number) {
    return moves.slice(start, end).map((move, i) => {
      const step = start + i + 1
      return <button key={step} aria-current={cursor === step} onClick={() => seek(step)}>
        {move.turn === 'w' ? move.number + '. ' : i === 0 ? move.number + '... ' : ''}{move.san}
      </button>
    })
  }
  return <section ref={panel} className="try-line" aria-label="Variation">
    <div><strong>Variation</strong><button onClick={close}>Return to game</button></div>
    <div className="try-moves">{buttons(0, enabled ? played : branch.visited)}</div>
    <small>{!enabled ? 'Stockfish is off in Settings.' : error || (!ready ? 'Finding a continuation…'
      : !line?.moves.length ? 'No further moves.' : 'Stockfish continuation · ' + formatScore(line))}</small>
    {enabled && moves.length > played && <div className="try-moves" aria-label="Stockfish continuation">
      {buttons(played, moves.length)}
    </div>}
  </section>
}
