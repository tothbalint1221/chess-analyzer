import { Chess } from 'chess.js'
import { useMemo } from 'react'
import { whiteShare } from '../analysis'
import { useEngine } from '../analysis/useEngine'
import type { AnalysisApiClient, Color } from '../api'
import type { ReviewScore } from '../api/GamesApiClient'
import { EvaluationBar } from '../components/EvaluationBar'
import type { EngineSettings } from '../settings'
import { score } from './review'
import type { ReviewBranch } from './useReviewLine'

interface Props {
  api: AnalysisApiClient
  orientation: Color
  engine: EngineSettings
  active: boolean
  fen: string
  saved?: ReviewScore
  branch?: ReviewBranch
}

export function ReviewEvaluation({ api, orientation, engine, active, fen, saved, branch }: Props) {
  const anchor = branch?.anchor.fen === fen
  const live = !!branch?.cursor
  const terminal = useMemo(() => {
    if (!live) return
    const board = new Chess(fen)
    if (board.isCheckmate()) return { cp: null, mate: 0 }
    if (board.isDraw()) return { cp: 0, mate: null }
  }, [live, fen])
  // The continuation already includes its starting score. Never replace its moves when browsing.
  const { evaluation, state } = useEngine(api, fen, { ...engine, lines: 1, showLines: true },
    active && live && !anchor && !terminal)
  const line = anchor ? branch.line : evaluation?.lines[0]
  const value = !live ? saved : terminal ?? (line && { cp: line.score_cp, mate: line.mate })
  if (live && !engine.enabled) return null
  if (!value || (value.cp == null && value.mate == null)) {
    const waiting = live && !terminal && (anchor ? !branch.ready : state === 'thinking' || state === 'off')
    return <div className="eval-bar eval-bar--pending" aria-busy={waiting}
      aria-label={waiting ? 'Evaluating position' : 'Evaluation unavailable'}>{waiting ? '…' : '—'}</div>
  }
  const share = value.mate === 0 ? (fen.split(' ')[1] === 'b' ? 100 : 0)
    : whiteShare({ score_cp: value.cp, mate: value.mate })
  return <EvaluationBar orientation={orientation} share={share} score={score(value).replace('+', '')}/>
}
