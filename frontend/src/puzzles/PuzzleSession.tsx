import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Chess, type Square } from 'chess.js'
import { ArrowLeft, Lightbulb, RotateCcw } from 'lucide-react'
import type { Attempt, PuzzleScore } from '../api/PuzzleApiClient'
import type { Settings } from '../settings'
import { Board } from '../components/Board'
import type { PuzzleLine } from './PuzzleLine'

interface Props {
  line: PuzzleLine
  settings: Settings
  history: ReactNode
  submit: (attempt: Attempt) => Promise<PuzzleScore>
  back: () => void
  next: () => void
  busy: boolean
}

export function PuzzleSession({ line, settings, history, submit, back, next, busy }: Props) {
  const [index, setIndex] = useState(0)
  const [hint, setHint] = useState(0)
  const [promotion, setPromotion] = useState('')
  const [result, setResult] = useState<ReturnType<PuzzleLine['play']>>()
  const [score, setScore] = useState<PuzzleScore>()
  const [saveError, setSaveError] = useState(false)
  const [solution, setSolution] = useState(false)
  const started = useRef(0)
  const hinted = useRef(false)
  const position = line.positions[index]
  const turn = index % 2 === 1 && !result
  const saving = !!result && !score && !saveError
  const display = result && !solution ? result : position
  useEffect(() => {
    if (result || turn) return
    const timer = window.setTimeout(() => {
      if (!index) started.current = performance.now()
      setIndex(index + 1)
    }, 450)
    return () => window.clearTimeout(timer)
  }, [index, result, turn])

  function play(uci: string) {
    if (uci.length === 4 && new Chess(position.fen).get(uci.slice(0, 2) as Square)?.type === 'p' && /[18]$/.test(uci)) {
      setPromotion(uci)
      return
    }
    setPromotion('')
    const move = line.play(index, uci)
    if (move.correct && !move.solved) {
      setHint(0)
      setIndex(index + 1)
      return
    }
    setResult(move)
    submit({ solved: move.solved, hinted: hinted.current, seconds: (performance.now() - started.current) / 1000 })
      .then(setScore).catch(() => setSaveError(true))
  }

  return <div className="workspace puzzle-workspace">
    <div className="table">
      <Board settings={settings} orientation={line.orientation} fen={display.fen} lastMove={display.lastMove}
        highlightPiece={turn && hint === 2 ? line.puzzle.moves[index].slice(0, 2) as Square : undefined}
        onMove={turn && !promotion && !busy ? play : undefined}/>
      {history}
    </div>
    <div className="card puzzle-session">
      <button className="back" disabled={saving || busy} onClick={back}><ArrowLeft size={16}/> Custom puzzles</button>
      <div className="puzzle-prompt" aria-live="polite">
        <small>{line.orientation} · #{line.puzzle.id}</small>
        <h2>{result ? result.solved ? 'Solved!' : 'Not quite' : turn ? 'Find the best move' : 'Opponent to move'}</h2>
        {score && <p>Rating {score.rating_after} · {score.delta > 0 ? '+' : ''}{score.delta}</p>}
        {saving && <p>Saving…</p>}
        {saveError && <p role="alert">Could not confirm the save. Check your history before retrying.</p>}
        {turn && hint > 0 && <p>{line.idea}</p>}
      </div>
      {promotion && <div className="puzzle-actions">{['q','r','b','n'].map(piece =>
        <button key={piece} onClick={() => play(promotion + piece)}>{piece.toUpperCase()}</button>)}</div>}
      {turn && settings.puzzleHints && !promotion && <button disabled={hint === 2} onClick={() => {
        hinted.current = true
        setHint(hint + 1)
      }}><Lightbulb size={17}/> {hint ? 'Highlight piece' : 'Get a hint'}</button>}
      {result && <>
        {!result.solved && <div className="puzzle-actions">
          <button disabled={busy || saving} onClick={() => {
            hinted.current = false
            setSolution(false)
            setResult(undefined)
            setScore(undefined)
            setSaveError(false)
            setHint(0)
            setIndex(0)
          }}><RotateCcw size={16}/> Retry</button>
          <button onClick={() => { setSolution(true); setIndex(2) }}>Show solution</button>
        </div>}
        {solution && <div className="puzzle-actions">{line.positions.slice(2).map((p, i) =>
          <button key={i} aria-current={index === i + 2} onClick={() => setIndex(i + 2)}>{p.san}</button>)}</div>}
        <button className="primary" onClick={next} disabled={busy || saving}>Next puzzle</button>
      </>}
    </div>
  </div>
}
