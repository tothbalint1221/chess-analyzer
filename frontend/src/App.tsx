import { BoardWorkspace } from './components/BoardWorkspace'
import { useEffect, useState, type CSSProperties } from 'react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { BookOpen, Bot, UserRound, SlidersHorizontal } from 'lucide-react'
import { HttpApiClient, type Color, type Repertoire } from './api'
import { Navigation, type Page } from './components/Navigation'
import { StockfishPractice } from './components/StockfishPractice'
import { Board } from './components/Board'
import { TrainingPanel } from './components/TrainingPanel'
import { useAppHistory } from './components/useAppHistory'
import type { Training } from './training/types'
import type { Position } from './components/LinePlayback'
import { OpeningPicker } from './pages/OpeningPicker'
import { SettingsPage } from './pages/SettingsPage'
import { LocalStorageSettingsStore } from './settings'
import { BoardWidth, savedWidth } from './components/BoardResize'
import { BoardFrame } from './components/BoardFrame'
import { useTraining } from './training/useTraining'
import { useSound } from './sound'
import { useProfile } from './settings/useProfile'
import { StatsPage } from './pages/StatsPage'
import { RepertoirePage } from './pages/RepertoirePage'
import { AnalysisPage } from './pages/AnalysisPage'
import { GamesPage } from './pages/GamesPage'
import { PuzzlesPage } from './puzzles/PuzzlesPage'
import { WoodpeckerPage } from './puzzles/WoodpeckerPage'
import type { ReviewPosition } from './analysis/reviewTree'
import './style.css'
import './profile.css'

const store = new LocalStorageSettingsStore()

const api = new HttpApiClient()

export function App() {
  const { view, navigate } = useAppHistory()
  const { page, trainer } = view
  const setPage = (page: Page) => navigate({ page })
  const inTrainer = page === 'trainer'
  const [width, setWidth] = useState(savedWidth)
  const [editing, setEditing] = useState<Repertoire>()
  const [dirty, setDirty] = useState(false)
  const [catalogVersion, setCatalogVersion] = useState(0)
  const [analysis, setAnalysis] = useState<{ key: number; moves: string[]; review?: ReviewPosition; puzzleSide?: Color }>()
  const continuing = trainer === 'stockfish' || trainer === 'masters' ? trainer : undefined
  /** The line Train this opening asked for; a new key remounts the picker so it opens that line. */
  const [pickerTarget, setPickerTarget] = useState<{ key: number; openingId: string; lineId?: string }>()
  const session = useState<Training>()
  const training = trainer === 'picker' ? undefined : session[0]
  const completedId = training?.state.done ? training.state.session_id : undefined
  const { settings, update, picker, stats, name, warning, reload } = useProfile(api, store, completedId)
  const sound = useSound(settings.sound)

  const [flipped, setFlipped] = useState(false)
  const { busy, waiting, neighbours, canContinue, engineAvailable, start, play, restart, changeLine, toggleHint, reset } =
    useTraining(api, session, sound, () => {
      window.scrollTo(0, 0)
      setFlipped(false)
    })
  const [position, setPosition] = useState<Position>()
  const [preview, setPreview] = useState<Color>('white')
  const color = training?.settings.color ?? preview
  const orientation = flipped ? (color === 'white' ? 'black' : 'white') : color

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (!inTrainer || busy || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea,[contenteditable]')) return
      const key = event.key.toLowerCase()
      if (key === settings.shortcuts.flip) setFlipped(value => !value)
      if (!training || continuing) return
      if (key === settings.shortcuts.restart) void restart()
      if (key === settings.shortcuts.hint) void toggleHint()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  function analyze(moves: string[], ply = moves.length) {
    const game = new Chess()
    const uci = moves.map(move => game.move(move).lan)
    openAnalysis([], undefined, { startFen: DEFAULT_POSITION, moves: uci, ply, variation: [], cursor: 0 })
  }

  function analyzePuzzle(position: ReviewPosition, side: Color) {
    openAnalysis([], undefined, position, side)
  }

  function openAnalysis(uci: string[], item?: Repertoire, review?: ReviewPosition, puzzleSide?: Color) {
    if (dirty && !window.confirm('Replace your unsaved analysis?')) return
    setDirty(false)
    setEditing(item)
    setAnalysis(previous => ({ key: (previous?.key ?? 0) + 1, moves: uci, review, puzzleSide }))
    navigate({ page: 'analysis', panel: 'play', fromPuzzle: puzzleSide ? true : undefined })
    window.scrollTo(0, 0)
  }

  function refreshCatalog(id: string) {
    reload()
    setCatalogVersion(version => version + 1)
    if (training?.settings.opening_id === id) {
      navigate({ trainer: 'picker' })
      reset()
    }
  }

  function trainFromAnalysis(openingId: string, lineId?: string) {
    if (training && !training.state.done && !window.confirm('Leave the line you are training?')) return
    reset()
    setFlipped(false)
    setPickerTarget(target => ({ key: (target?.key ?? 0) + 1, openingId, lineId }))
    navigate({ page: 'trainer', trainer: 'picker' })
  }

  function player(isYou: boolean) {
    return <div className="player">
      {isYou ? <UserRound size={17}/> : <Bot size={19}/>}
      {isYou ? 'You' : 'Book bot'}
      {training && <small>{isYou === (color === 'white') ? 'White' : 'Black'}</small>}
    </div>
  }

  return <Navigation page={page} select={page => page === 'analysis' ? navigate({ page, panel: 'menu', fromPuzzle: undefined }) : setPage(page)} name={name}>
    <BoardWidth.Provider value={setWidth}>
    <main data-figurines={settings.figurineNotation} style={{ '--preferred-board': width ? width + 'px' : undefined } as CSSProperties}>
      {warning && <div role="alert" className="profile-warning">{warning}<button onClick={reload}>Retry</button></div>}
      {page === 'stats' && <StatsPage api={api} rows={stats} onTrain={() => setPage('trainer')}/>}
      {page === 'repertoire' && <RepertoirePage api={api} onEdit={item => openAnalysis([], item)}
        onTrain={id => trainFromAnalysis(id)} onDeleted={id => {
          if (editing?.id === id) setEditing(undefined)
          refreshCatalog(id)
        }}/>}
      {(page === 'puzzles' || view.fromPuzzle) && <div hidden={page !== 'puzzles'}>
        {view.woodpecker
          ? <WoodpeckerPage api={api} settings={settings} onAnalyze={analyzePuzzle} back={() => navigate({ woodpecker: false })}/>
          : <PuzzlesPage api={api} settings={settings} onAnalyze={analyzePuzzle} onWoodpecker={() => navigate({ woodpecker: true })}/>}
      </div>}
      {page === 'settings' && <SettingsPage settings={settings} update={update} />}
      {(page === 'games' || view.game) && <div hidden={page !== 'games'}>
        <GamesPage api={api} settings={settings} active={page === 'games'}
          onAnalyze={review => openAnalysis([], undefined, review)}
          navigation={{ selected: view.game, select: game => navigate({ game }) }}/>
      </div>}
      <div hidden={page !== 'analysis'}>
        <AnalysisPage editing={editing} initialReview={analysis?.review} onGames={() => setPage('games')} onDirty={setDirty} onReset={() => setEditing(undefined)}
          initialOrientation={analysis?.puzzleSide} onPuzzle={view.fromPuzzle ? () => setPage('puzzles') : undefined}
          panel={view.panel} setPanel={panel => navigate({ panel })}
          onSaved={item => { setEditing(item); refreshCatalog(item.id) }}
          key={analysis?.key} initialMoves={analysis?.moves} api={api} settings={settings} onTrain={trainFromAnalysis} active={page === 'analysis'}/>
      </div>
      <div hidden={!inTrainer}>
      <div className="heading"><h1>Opening trainer</h1>
      </div>
      <BoardWorkspace name="training">
      <div className="workspace">
        {training && continuing ? <StockfishPractice mode={continuing} engineAvailable={engineAvailable} api={api} training={training} settings={settings}
          orientation={orientation} active={inTrainer} onExit={() => navigate({ trainer: 'line' })}
          onSound={() => update({ sound: !settings.sound })} setWidth={setWidth}
          onFlip={() => setFlipped(!flipped)} onAnalyze={analyze}/> : <>
        <BoardFrame setWidth={setWidth} onAnalyze={training ? () => analyze(training.moves) : undefined}
          active={!!training} busy={busy} done={!!training?.state.done}
          sound={settings.sound} onSound={() => update({ sound: !settings.sound })}
          onFlip={() => setFlipped(!flipped)} onHint={toggleHint} onRetry={restart}
          message={training?.feedback ?? (training?.state.done ? 'Line complete' : waiting ? 'Bot to move'
            : training?.hintName ?? (busy ? 'Checking…' : 'Your turn'))}
        >
          {player(flipped)}
          {inTrainer && <Board
            settings={settings}
            hint={training?.hint}
            orientation={orientation}
            fen={training ? training.state.fen : position?.fen}
            lastMove={training ? training.lastMove : position?.lastMove}
            onMove={training && !training.state.done && !busy ? play : undefined}
          />}
          {player(!flipped)}
        </BoardFrame>
        <aside>
          {training
            ? <TrainingPanel training={training} busy={busy} onRestart={restart} onHint={toggleHint} waiting={waiting}
                engineAvailable={engineAvailable} onContinue={canContinue ? mode => navigate({ trainer: mode }) : undefined}
                neighbours={neighbours} onChangeLine={changeLine}
                onExit={() => { setPreview('white'); navigate({ trainer: 'picker' }); setFlipped(false) }} />
            : <><SlidersHorizontal className="setup-icon" size={20}/>
                <OpeningPicker key={`${pickerTarget?.key ?? 0}-${catalogVersion}`} initialSelection={pickerTarget} profile={picker} active={inTrainer} onPreview={setPosition} api={api}
                  onStart={(...args) => { start(...args); navigate({ trainer: 'line' }) }}
                  onColorChange={c => { setPreview(c); setFlipped(false) }} /></>}
          <div className="tip"><BookOpen size={18}/><span>Each move by White or Black counts as one step.</span></div>
        </aside>
        </>}
      </div>
      </BoardWorkspace>
      </div>
    </main>
    </BoardWidth.Provider>
  </Navigation>
}
