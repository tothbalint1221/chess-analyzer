import { BoardWorkspace } from '../components/BoardWorkspace'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Square } from 'chess.js'
import { ArrowLeft, Lightbulb, Microscope, RotateCcw } from 'lucide-react'
import type { ReviewPosition } from '../analysis/reviewTree'
import type { Attempt, PuzzleScore } from '../api/PuzzleApiClient'
import type { Settings } from '../settings'
import { Board } from '../components/Board'
import type { PuzzleLine } from './PuzzleLine'

export type AnalyzePuzzle = (position: ReviewPosition, side: PuzzleLine['orientation']) => void

interface Props {
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  onAnalyze?: AnalyzePuzzle
  line: PuzzleLine
  settings: Settings
  history: ReactNode
  submit: (attempt: Attempt) => Promise<PuzzleScore | null>
  mode?: 'custom' | 'woodpecker'
  nextLabel?: string
  back: () => void
  next: () => void
  busy: boolean
}

export function PuzzleSession({ attemptKey, setCollapsed, ...props }: Props & { attemptKey: string | number }) {
  // The browser exits fullscreen if the workspace itself is remounted.
  return <BoardWorkspace name="puzzle" collapsed={props.collapsed} setCollapsed={setCollapsed}>
    <PuzzleAttempt key={attemptKey} {...props}/>
  </BoardWorkspace>
}

function PuzzleAttempt({ line, settings, history, submit, back, next, busy, mode = 'custom',
  nextLabel, onAnalyze, collapsed }: Omit<Props, 'setCollapsed'>) {
  const workspace = useRef<HTMLDivElement>(null)
  const woodpecker = mode === 'woodpecker'
  const [index, setIndex] = useState(0)
  const [hint, setHint] = useState(0)
  const [result, setResult] = useState<ReturnType<PuzzleLine['play']>>()
  const [score, setScore] = useState<PuzzleScore | null>()
  const [saveError, setSaveError] = useState(false)
  const [solution, setSolution] = useState(false)
  const started = useRef(0)
  const [hinted, setHinted] = useState(false)
  const [cursor, setCursor] = useState<number>()
  const end = solution ? line.positions.length - 1 : index + (result ? 1 : 0)
  const viewed = cursor ?? end
  const reviewing = viewed !== end
  const turn = index % 2 === line.firstTurn && !result
  const solutionStart = line.firstTurn + 1
  const saving = !!result && score === undefined && !saveError
  const display = result && !solution && !reviewing ? result : line.positions[viewed]
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (workspace.current?.closest('[hidden]') || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
          document.querySelector('dialog[open], [role="dialog"]') ||
          (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -1 : 1
      setCursor(current => {
        const target = Math.max(0, (current ?? end) + step)
        return target >= end ? undefined : target
      })
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [end])
  useEffect(() => {
    if (turn && index === line.firstTurn) started.current = performance.now()
  }, [index, turn, line])
  useEffect(() => {
    if (result || turn || reviewing) return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
    }, 450)
    return () => window.clearTimeout(timer)
  }, [index, result, turn, reviewing])

  function play(uci: string) {
    const move = line.play(index, uci)
    if (move.correct && !move.solved) {
      setHint(0)
      setIndex(index + 1)
      return
    }
    setResult(move)
    submit({ solved: move.solved, hinted, seconds: (performance.now() - started.current) / 1000 })
      .then(setScore).catch(() => setSaveError(true))
  }

  function analyze() {
    if (!result) return
    const attempt = solution ? undefined : { index, lastMove: result.lastMove }
    onAnalyze?.(line.analysis(viewed, attempt), line.orientation)
  }

  const status = display.mate ? 'Checkmate!' : solution ? 'Solution' : reviewing ? 'Reviewing moves' :
    result ? result.solved ? 'Solved!' : 'Not quite' : turn ? 'Find the best move' : 'Opponent to move'
  const advance = <button className="primary" onClick={next} disabled={busy || saving || (woodpecker && saveError)}>
    {nextLabel ?? 'Next puzzle'}
  </button>
  return <div ref={workspace} className="workspace puzzle-workspace puzzle-play">
    {(result || reviewing) && <div className="puzzle-compact" role="status">
      <strong>{saveError ? 'Save failed' : status}</strong>
      {result ? advance : <button onClick={() => setCursor(undefined)}>Return</button>}
    </div>}
    <div className="table">
      <Board settings={settings} orientation={line.orientation} fen={display.fen} lastMove={display.lastMove}
        highlightPiece={!reviewing && turn && hint === 2 ? line.puzzle.moves[index].slice(0, 2) as Square : undefined}
        onMove={!reviewing && turn && !busy ? play : undefined}/>
      {display.mate && <span className="puzzle-mate" aria-hidden="true">Checkmate!</span>}
      {history}
    </div>
    <div className="card puzzle-session" hidden={collapsed}>
      <div className="puzzle-toolbar">
        <button className="back" disabled={saving || busy} onClick={back}><ArrowLeft size={16}/> {woodpecker ? 'Woodpecker' : 'Custom puzzles'}</button>
        {onAnalyze && <button disabled={!result || saving || busy} onClick={analyze}
          title={result ? 'Analyze this position' : 'Finish your attempt to analyze'}>
          <Microscope size={17}/> Analyze
        </button>}
      </div>
      <div className="puzzle-prompt" aria-live="polite">
        <small>{line.orientation}{!woodpecker && ' · #' + line.puzzle.id}</small>
        <h2>{status}</h2>
        {score && <p>Rating {score.rating_after} · {score.delta > 0 ? '+' : ''}{score.delta}</p>}
        {saving && <p>Saving…</p>}
        {woodpecker && result?.solved && hinted && <p>Solved with a hint. This counts as practice.</p>}
        {saveError && <p role="alert">Could not confirm the save. {woodpecker ? 'Return to Woodpecker to check your progress.' : 'Check your history before retrying.'}</p>}
        {!reviewing && turn && hint > 0 && <p>{line.idea}</p>}
      </div>
      {reviewing && !solution && <button onClick={() => setCursor(undefined)}>Return to latest move</button>}
      {!reviewing && turn && settings.puzzleHints && <button disabled={hint === 2} onClick={() => {
        setHinted(true)
        setHint(hint + 1)
      }}><Lightbulb size={17}/> {hint ? 'Highlight piece' : 'Get a hint'}</button>}
      {result && <>
        {!result.solved && <div className="puzzle-actions">
          {!woodpecker && <button disabled={busy || saving} onClick={() => {
            setHinted(false)
            setSolution(false)
            setCursor(undefined)
            setResult(undefined)
            setScore(undefined)
            setSaveError(false)
            setHint(0)
            setIndex(0)
          }}><RotateCcw size={16}/> Retry</button>}
          <button onClick={() => { setSolution(true); setCursor(solutionStart) }}>Show solution</button>
        </div>}
        {solution && <div className="puzzle-actions">{line.positions.slice(solutionStart).map((p, i) =>
          <button key={i} aria-current={viewed === i + solutionStart} onClick={() => setCursor(i + solutionStart)}>{p.san}</button>)}</div>}
        {!collapsed && advance}
      </>}
    </div>
  </div>
}
