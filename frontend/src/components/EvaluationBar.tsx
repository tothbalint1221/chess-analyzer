import type { Color } from '../api'

export function EvaluationBar({ orientation, share, score }: { orientation: Color; share: number; score: string }) {
  return <div className={'eval-bar' + (orientation === 'black' ? ' eval-bar--flipped' : '')}
    role="meter" aria-label="Evaluation" aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.round(share)} aria-valuetext={score || 'Waiting for evaluation'}>
    <div className="eval-bar__white" style={{ height: share + '%' }}/>
    <span className={'eval-bar__score' + (share >= 50 ? ' eval-bar__score--white' : '')}>{score}</span>
  </div>
}
