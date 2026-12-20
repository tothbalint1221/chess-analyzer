import { formatScore } from '../analysis'
import type { ReviewBranch } from './useReviewLine'
import './tryLine.css'

export function TryLine({ branch, seek, close, enabled }: {
  branch: ReviewBranch; seek: (step: number) => void; close: () => void; enabled: boolean
}) {
  const { moves, cursor, played, ready, line, error } = branch
  function buttons(start: number, end: number) {
    return moves.slice(start, end).map((move, i) => {
      const step = start + i + 1
      return <button key={step} aria-current={cursor === step} onClick={() => seek(step)}>
        {move.turn === 'w' ? move.number + '. ' : i === 0 ? move.number + '... ' : ''}{move.san}
      </button>
    })
  }
  return <section className="try-line" aria-label="Variation">
    <div><strong>Variation</strong><button onClick={close}>Return to game</button></div>
    <div className="try-moves">{buttons(0, enabled ? played : branch.visited)}</div>
    <small>{!enabled ? 'Stockfish is off in Settings.' : error || (!ready ? 'Finding a continuation…'
      : !line?.moves.length ? 'No further moves.' : 'Stockfish continuation · ' + formatScore(line))}</small>
    {enabled && moves.length > played && <div className="try-moves" aria-label="Stockfish continuation">
      {buttons(played, moves.length)}
    </div>}
  </section>
}
