import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownUp, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, GraduationCap, RotateCcw, Scissors, Undo2 } from 'lucide-react'
import { Chess } from 'chess.js'
import type { AnalysisApiClient, ApiClient, EngineLine, Repertoire, RepertoireApiClient } from '../api'
import {
  addMove, addMoves, createTree, currentLine, formatScore, last, next, pathTo, ROOT, select,
  useEngine, useOpening, whiteShare, type MoveTree,
} from '../analysis'
import { Board } from '../components/Board'
import type { Settings } from '../settings'
import { soundForMove, useSound } from '../sound'
import { RepertoireSave } from '../components/RepertoireSave'
import { cutBranch, importLines } from '../analysis/repertoireTree'
import './analysis.css'
import './repertoire.css'

export interface AnalysisPageProps {
  api: ApiClient & AnalysisApiClient & RepertoireApiClient
  editing?: Repertoire
  onSaved: (item: Repertoire) => void
  onReset: () => void
  onDirty: (dirty: boolean) => void
  settings: Settings
  /** Opens the trainer on this line. */
  onTrain: (openingId: string, lineId: string) => void
  /** False while another page is shown: no engine requests, no keyboard handling. */
  active: boolean
  /** Moves (UCI from the start position) to open with, e.g. from the trainer. Read on mount only:
   *  give the page a new `key` to load other moves. */
  initialMoves?: string[]
}

/** Engine moves as SAN, for reading. */
function sanLine(fen: string, moves: string[], count = 10): string[] {
  const game = new Chess(fen)
  const words: string[] = []
  for (const uci of moves.slice(0, count)) {
    const number = game.turn() === 'w' ? `${game.moveNumber()}. ` : words.length === 0 ? `${game.moveNumber()}... ` : ''
    try {
      words.push(number + game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san)
    } catch {
      break
    }
  }
  return words
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
}

export function AnalysisPage({ api, settings, onTrain, active, initialMoves, editing, onSaved, onReset, onDirty }: AnalysisPageProps) {
  const [start] = useState(() => editing ? importLines(editing.lines) : addMoves(createTree(), ROOT, initialMoves ?? []))
  const [tree, setTree] = useState<MoveTree>(start.tree)
  const [current, setCurrent] = useState(start.id)
  /** The position before the engine line opened last; B returns here. */
  const [engineBase, setEngineBase] = useState<string>()
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const play = useSound(settings.sound)

  const [baseline, setBaseline] = useState(start.tree)
  const dirty = useMemo(() => {
    if (tree === baseline) return false
    const keys = Object.keys(tree.nodes)
    return keys.length !== Object.keys(baseline.nodes).length || keys.some(id => !baseline.nodes[id])
  }, [tree, baseline])
  useEffect(() => onDirty(dirty), [dirty, onDirty])

  const node = tree.nodes[current]
  const moves = useMemo(() => pathTo(tree, current).map(step => step.uci), [tree, current])
  const opening = useOpening(api, moves, active)
  const engine = settings.engine
  const { evaluation, state } = useEngine(api, node.fen, engine, active)
  const best = evaluation?.lines[0]

  const go = useCallback((id: string | undefined) => {
    if (id === undefined) return
    setTree(tree => select(tree, id))
    setCurrent(id)
  }, [])

  const onMove = useCallback((uci: string) => {
    const result = addMove(tree, current, uci)
    if (!result) return
    play(soundForMove(node.fen, result.tree.nodes[result.id].uci))
    setTree(result.tree)
    setCurrent(result.id)
  }, [tree, current, node.fen, play])

  function openLine(line: EngineLine, count: number) {
    const result = addMoves(tree, current, line.moves.slice(0, count))
    setEngineBase(base => base ?? current)
    setTree(result.tree)
    setCurrent(result.id)
  }

  function back() {
    if (engineBase === undefined || !tree.nodes[engineBase]) return
    go(engineBase)
    setEngineBase(undefined)
  }

  function removeBranch() {
    if (node.children.length && !window.confirm('Remove ' + node.san + ' and all its continuations?')) return
    const result = cutBranch(tree, current)
    setTree(result.tree)
    setCurrent(result.id)
    setEngineBase(undefined)
  }

  function restart() {
    if (dirty && !window.confirm('Discard your unsaved analysis?')) return
    onReset()
    const empty = createTree()
    setBaseline(empty)
    setTree(empty)
    setCurrent(ROOT)
    setEngineBase(undefined)
  }

  useEffect(() => {
    if (!active) return
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof Element && event.target.closest("dialog")) return
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      const actions: Record<string, () => void> = {
        ArrowLeft: () => go(node.parent ?? undefined),
        ArrowRight: () => go(next(tree, current)),
        ArrowUp: () => go(ROOT),
        ArrowDown: () => go(last(tree, current)),
        b: back,
        [settings.shortcuts.flip]: () => setOrientation(side => (side === 'white' ? 'black' : 'white')),
      }
      const action = actions[key]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  const line = currentLine(tree, current)
  const gameOver = new Chess(node.fen).isGameOver()
  const share = best ? whiteShare(best) : 50

  return <>
  <div className="heading analysis-heading">
    <h1>{editing?.name ?? 'Analysis'}</h1>
    <div className="repertoire-actions">
      <button title="Remove move and continuation" aria-label="Remove move and continuation"
        disabled={current === ROOT} onClick={removeBranch}><Scissors size={17}/></button>
      <RepertoireSave api={api} tree={tree} editing={editing}
        onSaved={item => { setBaseline(tree); onSaved(item) }}/>
    </div>
  </div>
  <section className="analysis workspace">
    <div className="analysis__board">
      {engine.enabled && engine.evalBar &&
        <div className={'eval-bar' + (orientation === 'black' ? ' eval-bar--flipped' : '')}
          role="meter" aria-label="Evaluation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}>
          <div className="eval-bar__white" style={{ height: `${share}%` }}/>
          <span className={'eval-bar__score' + (share >= 50 ? ' eval-bar__score--white' : '')}>
            {best ? formatScore(best).replace('+', '') : ''}
          </span>
        </div>}
      <div className="analysis__ground">
        <Board settings={settings} fen={node.fen} orientation={orientation} lastMove={node.uci || undefined}
          hint={engine.enabled && engine.bestMoveArrow ? best?.moves[0] : undefined} onMove={onMove}/>
      </div>
    </div>

    <aside className="analysis__panel card">
      <div className="analysis__opening">
        <div>
          <h2>{opening ? opening.opening_name : 'Free analysis'}</h2>
          <p>{opening ? opening.line_name : 'Play moves for both sides. The opening is named as you go.'}</p>
        </div>
        {opening && <button className="analysis__train" onClick={() => onTrain(opening.opening_id, opening.line_id)}>
          <GraduationCap size={16}/> Train this opening
        </button>}
      </div>

      {engine.enabled && engine.showLines && <section className="engine-lines" aria-label="Engine lines">
        <p className="engine-lines__status">
          {state === 'unavailable' ? 'Stockfish is not installed. The board works without it.'
            : state === 'error' ? 'The engine did not answer.'
            : gameOver ? 'Game over.'
            : evaluation ? `Stockfish · depth ${evaluation.depth}${state === 'thinking' ? ' · thinking…' : ''}`
            : 'Thinking…'}
        </p>
        {evaluation?.lines.map((engineLine, index) =>
          <div key={index} className="engine-line">
            <b>{formatScore(engineLine)}</b>
            <div className="engine-line__moves">
              {sanLine(node.fen, engineLine.moves).map((label, i) =>
                <button key={i} onClick={() => openLine(engineLine, i + 1)}>{label}</button>)}
            </div>
          </div>)}
      </section>}
      {!engine.enabled && <p className="engine-lines__status">Stockfish is turned off in Settings.</p>}

      <ol className="move-list" aria-label="Moves">
        {line.map(step => {
          const parent = tree.nodes[step.parent!]
          const siblings = parent.children.filter(id => id !== step.id)
          return <Fragment key={step.id}>
            {step.ply % 2 === 1 && <li className="move-list__number">{(step.ply + 1) / 2}.</li>}
            <li><button className="move" aria-current={step.id === current} onClick={() => go(step.id)}>{step.san}</button>
              {siblings.length > 0 && <span className="move-list__alternatives">
                ({siblings.map(id => <button key={id} className="move move--alternative" onClick={() => go(last(tree, id))}>
                  {tree.nodes[id].san}</button>)})
              </span>}
            </li>
          </Fragment>
        })}
      </ol>

      <div className="analysis__controls">
        <button aria-label="First position" title="First position (↑)" onClick={() => go(ROOT)}><ChevronFirst size={18}/></button>
        <button aria-label="Previous move" title="Previous move (←)" onClick={() => go(node.parent ?? undefined)}><ChevronLeft size={18}/></button>
        <button aria-label="Next move" title="Next move (→)" onClick={() => go(next(tree, current))}><ChevronRight size={18}/></button>
        <button aria-label="Last move" title="Last move (↓)" onClick={() => go(last(tree, current))}><ChevronLast size={18}/></button>
        <button aria-label="Back before the engine line" title="Back before the engine line (B)" disabled={engineBase === undefined} onClick={back}><Undo2 size={18}/></button>
        <button aria-label="Flip board" title={`Flip board (${settings.shortcuts.flip.toUpperCase()})`}
          onClick={() => setOrientation(side => (side === 'white' ? 'black' : 'white'))}><ArrowDownUp size={18}/></button>
        <button aria-label="New analysis" title="New analysis" onClick={restart}><RotateCcw size={18}/></button>
      </div>
    </aside>
  </section>
  </>
}
