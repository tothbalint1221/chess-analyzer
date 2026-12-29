import { material, Material } from '../components/Material'
import { EvaluationBar } from '../components/EvaluationBar'
import { BoardWorkspace } from '../components/BoardWorkspace'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownUp, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, GraduationCap, RotateCcw, Scissors, Undo2 } from 'lucide-react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { MastersApiClient } from '../api'
import { AnalysisMenu, Explorer } from '../analysis/AnalysisMenu'
import { PositionEditor } from '../analysis/PositionEditor'
import { useAnalysisWorkspace } from '../analysis/useAnalysisWorkspace'
import { reviewTree, type ReviewPosition } from '../analysis/reviewTree'
import { MoveTable, Notation } from '../components/MoveTable'
import type { Panel } from '../components/useAppHistory'
import { ArrowLeft, Bookmark, Compass, Grid2X2 } from 'lucide-react'
import { SavedAnalyses } from '../analysis/SavedAnalyses'
import './analysisMenu.css'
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
  initialOrientation?: 'white' | 'black'
  onPuzzle?: () => void
  api: ApiClient & AnalysisApiClient & RepertoireApiClient & MastersApiClient
  onGames: () => void
  panel: Panel
  setPanel: (panel: Panel) => void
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
  initialReview?: ReviewPosition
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

export function AnalysisPage({ api, settings, onTrain, onGames, active, initialMoves, initialReview, initialOrientation, onPuzzle, editing, onSaved, onReset, onDirty, panel, setPanel }: AnalysisPageProps) {
  const [start] = useState(() => initialReview ? reviewTree(initialReview)
    : editing ? importLines(editing.lines) : addMoves(createTree(), ROOT, initialMoves ?? []))
  const [tree, setTree] = useState<MoveTree>(start.tree)
  const [current, setCurrent] = useState(start.id)
  /** The position before the engine line opened last; B returns here. */
  const [engineBase, setEngineBase] = useState<string>()
  const [orientation, setOrientation] = useState<'white' | 'black'>(initialOrientation ?? 'white')
  const play = useSound(settings.sound)
  const workspace = useAnalysisWorkspace(api, { tree, current, engineBase }, snapshot => {
    setTree(snapshot.tree)
    setCurrent(snapshot.current)
    setEngineBase(snapshot.engineBase)
  }, panel, setPanel)
  const { open, busy } = workspace
  const standard = tree.nodes[ROOT].fen === DEFAULT_POSITION
  const flip = () => setOrientation(side => side === 'white' ? 'black' : 'white')

  const [baseline, setBaseline] = useState(start.tree)
  const original = workspace.saved?.positions
  const dirty = workspace.positions.length !== (original?.length ?? 1) ||
    workspace.positions.some(({ tree }, i) => {
      const base = original?.[i].tree ?? baseline
      if (tree === base) return false
      const keys = Object.keys(tree.nodes)
      return tree.nodes[ROOT].fen !== base.nodes[ROOT].fen ||
        keys.length !== Object.keys(base.nodes).length || keys.some(id => !base.nodes[id])
    })
  useEffect(() => onDirty(dirty), [dirty, onDirty])

  const node = tree.nodes[current]
  const home = panel === 'menu'
  const visibleFen = home ? DEFAULT_POSITION : node.fen
  const path = useMemo(() => pathTo(tree, current), [tree, current])
  const inventory = useMemo(() => material(tree.nodes[ROOT].fen, path), [tree, path])
  const moves = useMemo(() => path.map(step => step.uci), [path])
  const recognized = useOpening(api, moves, active && standard && panel === 'play')
  const opening = standard ? recognized : null
  const engine = settings.engine
  const { evaluation, state } = useEngine(api, visibleFen, engine, active && panel !== 'setup')
  const best = evaluation?.lines[0]

  const go = useCallback((id: string | undefined) => {
    if (id === undefined) return
    setTree(tree => select(tree, id))
    setCurrent(id)
  }, [])

  function onMove(uci: string) {
    if (home) {
      const empty = createTree()
      const first = addMove(empty, ROOT, uci)
      if (!first || !restart('play')) return
      play(soundForMove(DEFAULT_POSITION, uci))
      setTree(first.tree)
      setCurrent(first.id)
      return
    }
    const result = addMove(tree, current, uci)
    if (!result) return
    play(soundForMove(node.fen, result.tree.nodes[result.id].uci))
    setTree(result.tree)
    setCurrent(result.id)
  }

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

  function restart(target: Panel = 'menu') {
    if (dirty && !window.confirm('Discard your unsaved analysis?')) return
    onReset()
    workspace.reset(target)
    const empty = createTree()
    setBaseline(empty)
    setTree(empty)
    setCurrent(ROOT)
    setEngineBase(undefined)
    setOrientation('white')
    return true
  }

  useEffect(() => {
    if (!active || home || panel === 'setup' || panel === 'saved' || busy) return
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
    <h1>{home ? 'Analysis' : editing?.name ?? workspace.saved?.name ?? 'Analysis'}</h1>
    {panel === 'play' && <div className="repertoire-actions">
      <button title="Save analysis" aria-label="Save analysis" onClick={() => open('saved')}><Bookmark size={17}/></button>
      <button title="Opening Explorer" aria-label="Opening Explorer" onClick={() => open('explorer')}><Compass size={17}/></button>
      <button title="Remove move and continuation" aria-label="Remove move and continuation"
        disabled={current === ROOT} onClick={removeBranch}><Scissors size={17}/></button>
      {standard && workspace.index === 0 && <RepertoireSave api={api} tree={tree} editing={editing}
        onSaved={item => { setBaseline(tree); onSaved(item) }}/>}
    </div>}
  </div>
  <BoardWorkspace name="analysis" resetPanel={home} disabled={!home && panel !== 'play'}>
  <section className="analysis workspace">
    {panel === 'setup' ? <PositionEditor initial={workspace.previous === 'menu' ? DEFAULT_POSITION : node.fen} orientation={orientation} flip={flip} coordinates={settings.coordinates}
      back={workspace.back} load={workspace.load} busy={busy} error={workspace.error}/> : <>
    <div className="analysis__board">
      {engine.enabled && engine.evalBar &&
        <EvaluationBar orientation={home ? 'white' : orientation} share={share} score={best ? formatScore(best).replace('+', '') : ''}/>}
      {!home && <div className="analysis-material">
        <div><Material data={inventory} side={orientation === 'white' ? 'black' : 'white'}/></div>
        <div><Material data={inventory} side={orientation}/></div>
      </div>}
      <div className="analysis__ground">
        <Board settings={settings} fen={visibleFen} orientation={home ? 'white' : orientation} lastMove={home ? undefined : node.uci || undefined}
          hint={panel === 'play' && engine.enabled && engine.bestMoveArrow ? best?.moves[0] : undefined} onMove={busy || panel === 'saved' ? undefined : onMove}/>
      </div>
    </div>

    <aside className="analysis__panel card">
      {workspace.error && <div role="alert">{workspace.error}</div>}
      {workspace.notice && <div role="status">{workspace.notice}</div>}
      {panel === 'menu' ? <AnalysisMenu setup={() => open('setup')} start={() => restart('play')}
        saved={() => open('saved')} resume={dirty || editing || workspace.saved || tree.nodes[ROOT].children.length ? () => open('play') : undefined}
        games={onGames} explore={() => open('explorer')} load={workspace.load} busy={busy}/>
        : panel === 'saved' ? <SavedAnalyses positions={workspace.positions} index={workspace.index}
          active={workspace.saved} back={workspace.back} forget={() => workspace.setSaved(undefined)}
          save={item => { workspace.setSaved(item); open('play') }}
          resume={item => {
            if (dirty && !window.confirm('Discard your unsaved analysis?')) return
            onReset()
            setBaseline(createTree())
            workspace.resume(item)
          }}/>
        : panel === 'explorer' ? <Explorer key={node.fen} api={api} fen={node.fen} play={onMove}
          close={() => open(current === ROOT && !tree.nodes[ROOT].children.length && standard && !workspace.branches.length ? 'menu' : 'play')}/>
        : <>
      <div className="analysis-tools">
        <button className="back" onClick={onPuzzle ?? (() => open('menu'))}><ArrowLeft size={16}/> {onPuzzle ? 'Back to puzzle' : 'Back'}</button>
        <button onClick={() => open('setup')}><Grid2X2 size={16}/> Set up position</button>
        {!!workspace.branches.length && <select aria-label="Analysis branch" value={workspace.index}
          onChange={event => workspace.switchTo(Number(event.target.value))}>
          {workspace.branches.map((_, i) => <option key={i} value={i}>{i ? 'Position ' + i : 'Original analysis'}</option>)}
        </select>}
      </div>
      <div className="analysis__opening">
        <div>
          <h2>{opening ? opening.opening_name : standard ? 'Free analysis' : 'Custom position'}</h2>
          <p>{opening ? opening.line_name : 'Play moves for both sides.'}</p>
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
        {Array.from({ length: engine.lines }, (_, index) => {
          const engineLine = evaluation?.lines[index]
          if (!engineLine) return <div key={index} className="engine-line" aria-hidden="true"/>
          return <div key={index} className="engine-line">
            <b>{formatScore(engineLine)}</b>
            <div className="engine-line__moves" key={node.fen}>
              {sanLine(node.fen, engineLine.moves).map((label, i) =>
                <button key={i} onClick={() => openLine(engineLine, i + 1)}>{label}</button>)}
            </div>
          </div>
        })}
      </section>}
      {!engine.enabled && <p className="engine-lines__status">Stockfish is turned off in Settings.</p>}

      {node.comment && <p className="analysis-comment">{node.comment}</p>}
      <MoveTable moves={line.map(step => step.san)} startFen={tree.nodes[ROOT].fen} ply={node.ply}
        onSelect={ply => go(line[ply - 1].id)} alternatives={i => {
          const step = line[i]
          return tree.nodes[step.parent!].children.filter(id => id !== step.id).map(id =>
            <button key={id} className="move move--alternative" onClick={() => go(id)}>
              <Notation san={tree.nodes[id].san}/>
            </button>)
        }}/>

      <div className="analysis__controls">
        <button aria-label="First position" title="First position (↑)" onClick={() => go(ROOT)}><ChevronFirst size={18}/></button>
        <button aria-label="Previous move" title="Previous move (←)" onClick={() => go(node.parent ?? undefined)}><ChevronLeft size={18}/></button>
        <button aria-label="Next move" title="Next move (→)" onClick={() => go(next(tree, current))}><ChevronRight size={18}/></button>
        <button aria-label="Last move" title="Last move (↓)" onClick={() => go(last(tree, current))}><ChevronLast size={18}/></button>
        <button aria-label="Back before the engine line" title="Back before the engine line (B)" disabled={engineBase === undefined} onClick={back}><Undo2 size={18}/></button>
        <button aria-label="Flip board" title={`Flip board (${settings.shortcuts.flip.toUpperCase()})`}
          onClick={() => setOrientation(side => (side === 'white' ? 'black' : 'white'))}><ArrowDownUp size={18}/></button>
        <button aria-label="New analysis" title="New analysis" onClick={() => restart()}><RotateCcw size={18}/></button>
      </div>
      </>}
    </aside>
    </>}
  </section>
  </BoardWorkspace>
  </>
}
