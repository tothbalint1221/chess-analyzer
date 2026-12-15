import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import { BookOpen, Bot, UserRound, SlidersHorizontal } from 'lucide-react'
import { HttpApiClient, type Color, type StartRequest, type StartResponse } from './api'
import { Navigation, type Page } from './components/Navigation'
import { Board } from './components/Board'
import { TrainingPanel, type Training } from './components/TrainingPanel'
import { LinePreview } from './training/catalog'
import type { Position } from './components/LinePlayback'
import { OpeningPicker } from './pages/OpeningPicker'
import { SettingsPage } from './pages/SettingsPage'
import { LocalStorageSettingsStore } from './settings'
import { BoardFrame } from './components/BoardFrame'
import { neighbourLines, type LineRef, type NeighbourLines } from './training'
import { soundForMove, useSound } from './sound'
import { useProfile } from './settings/useProfile'
import { StatsPage } from './pages/StatsPage'
import { AnalysisPage } from './pages/AnalysisPage'
import './style.css'
import './profile.css'

const BOT_DELAY_MS = 450

interface PendingReply {
  readyAt: number
  final: Training
  before: string
}

const store = new LocalStorageSettingsStore()

const api = new HttpApiClient()

export function App() {
  const [page, setPage] = useState<Page>('analysis')
  const inTrainer = page === 'trainer'
  /** The line Train this opening asked for; a new key remounts the picker so it opens that line. */
  const [pickerTarget, setPickerTarget] = useState<{ key: number; openingId: string; lineId: string }>()
  const [training, setTraining] = useState<Training>()
  const [requesting, setBusy] = useState(false)
  const [reply, setReply] = useState<PendingReply>()
  const [neighbours, setNeighbours] = useState<NeighbourLines>({})
  const busy = requesting || !!reply
  const completedId = training?.state.done ? training.state.session_id : undefined
  const { settings, update, picker, stats, name, warning, reload } = useProfile(api, store, completedId)
  const sound = useSound(settings.sound)

  useEffect(() => {
    if (!reply) return
    const timer = window.setTimeout(() => {
      const { final, before } = reply
      setTraining(final)
      setReply(undefined)
      sound(final.state.done ? 'success' : soundForMove(before, final.lastMove!))
    }, Math.max(0, reply.readyAt - performance.now()))
    return () => window.clearTimeout(timer)
  }, [reply, sound])

  const selected = training?.settings
  useEffect(() => {
    if (!training || !completedId || !selected) return
    let active = true
    const group = training.names.group
    const catalog = group ? Promise.resolve([group]) : api.getOpenings()
    catalog.then(openings => {
      if (active) setNeighbours(neighbourLines(openings, selected.opening_id, selected.line_id))
    }).catch(() => {
      if (active) setTraining(t => t && { ...t, feedback: 'Could not load adjacent lines.' })
    })
    return () => { active = false }
  }, [completedId, selected])
  const [flipped, setFlipped] = useState(false)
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
      if (key === settings.shortcuts.restart) void restart()
      if (key === settings.shortcuts.hint) void toggleHint()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  async function toggleHint() {
    if (!training || training.state.done || busy) return
    if (training.hint) {
      setTraining({ ...training, hint: undefined, hintName: undefined, feedback: undefined })
      return
    }
    setBusy(true)
    try {
      const { move } = await api.getHint(training.state.session_id)
      if (move) setTraining({ ...training, feedback: undefined, hint: move,
        hintName: new Chess(training.state.fen).move(move).san })
    } catch {
      setTraining({ ...training, feedback: 'Hint unavailable. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function changeLine(target?: LineRef) {
    if (!training || busy || !target) return
    setBusy(true)
    try {
      const { opening, line } = target
      const request = { ...training.settings, opening_id: opening.id, line_id: line.id, depth: line.moves,
        start_ply: training.names.group ? training.settings.start_ply : 0 }
      const prefix = training.names.prefix?.slice(0, request.start_ply ?? 0)
      start(await api.startTraining(request), request, { opening: opening.name, line: line.name,
        group: training.names.group, prefix })
    } catch {
      setTraining({ ...training, feedback: 'Could not load the selected line.' })
    } finally {
      setBusy(false)
    }
  }

  function start(state: StartResponse, settings: StartRequest, names: Training['names']) {
    const first = state.bot_move
    window.scrollTo(0, 0)
    setFlipped(false)
    setNeighbours({})
    const path = new LinePreview(names.prefix ?? []).positions
    const before = path[path.length - 1]
    const initial = { state, settings, names, moves: path.slice(1).map(p => p.san), lastMove: before.lastMove || undefined }
    if (!first) {
      setTraining(initial)
      return
    }
    setTraining({ ...initial, state: { ...state, fen: before.fen, bot_move: null, done: false } })
    setReply({
      readyAt: performance.now() + BOT_DELAY_MS,
      before: before.fen,
      final: { ...initial, moves: [...initial.moves, new Chess(before.fen).move(first).san], lastMove: first },
    })
  }

  async function restart() {
    if (!training || busy) return
    setBusy(true)
    try {
      start(await api.startTraining(training.settings), training.settings, training.names)
    } catch {
      setTraining({ ...training, feedback: 'Could not restart. Check the server and try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function play(move: string, animationEnd: number) {
    if (!training || busy || training.state.done) return
    const { state, moves } = training
    const board = new Chess(state.fen)
    const playerMoves = [...moves, board.move(move).san]
    const afterPlayer: Training = {
      ...training, moves: playerMoves, feedback: undefined, hint: undefined, hintName: undefined,
      state: { ...state, fen: board.fen(), bot_move: null }, lastMove: move,
    }

    // Keep the dropped piece in place while the server checks the move.
    setTraining(afterPlayer)
    setBusy(true)
    try {
      const result = await api.playMove(state.session_id, move)
      if (!result.correct) {
        const expected = new Chess(state.fen).move(result.expected).san
        setTraining({ ...training, feedback: 'Try ' + expected + ' instead.' })
        sound('error')
        return
      }
      const final = { ...afterPlayer, state: { ...state, ...result } }
      if (!result.bot_move) {
        setTraining(final)
        sound(result.done ? 'success' : soundForMove(state.fen, move))
        return
      }
      sound(soundForMove(state.fen, move))
      setReply({
        readyAt: animationEnd + BOT_DELAY_MS,
        before: afterPlayer.state.fen,
        final: {
          ...final, lastMove: result.bot_move,
          moves: [...playerMoves, board.move(result.bot_move).san],
        },
      })
    } catch {
      setTraining({ ...training, feedback: 'Move could not be confirmed. Restart the line.' })
    } finally {
      setBusy(false)
    }
  }

  function trainFromAnalysis(openingId: string, lineId: string) {
    if (training && !training.state.done && !window.confirm('Leave the line you are training?')) return
    setTraining(undefined)
    setReply(undefined)
    setFlipped(false)
    setPickerTarget(target => ({ key: (target?.key ?? 0) + 1, openingId, lineId }))
    setPage('trainer')
  }

  function player(isYou: boolean) {
    return <div className="player">
      {isYou ? <UserRound size={17}/> : <Bot size={19}/>}
      {isYou ? 'You' : 'Book bot'}
      {training && <small>{isYou === (color === 'white') ? 'White' : 'Black'}</small>}
    </div>
  }

  return <Navigation page={page} select={setPage} name={name}>
    <main>
      {warning && <div role="alert" className="profile-warning">{warning}<button onClick={reload}>Retry</button></div>}
      {page === 'stats' && <StatsPage api={api} rows={stats} onTrain={() => setPage('trainer')}/>}
      {page === 'settings' && <SettingsPage settings={settings} update={update} />}
      <div hidden={page !== 'analysis'}>
        <AnalysisPage api={api} settings={settings} onTrain={trainFromAnalysis} active={page === 'analysis'}/>
      </div>
      <div hidden={!inTrainer}>
      <div className="heading"><h1>Opening trainer</h1>
      </div>
      <div className="workspace">
        <BoardFrame
          active={!!training} busy={busy} done={!!training?.state.done}
          sound={settings.sound} onSound={() => update({ sound: !settings.sound })}
          onFlip={() => setFlipped(!flipped)} onHint={toggleHint} onRetry={restart}
          message={training?.feedback ?? (training?.state.done ? 'Line complete' : reply ? 'Bot to move'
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
            ? <TrainingPanel training={training} busy={busy} onRestart={restart} onHint={toggleHint} waiting={!!reply}
                neighbours={neighbours} onChangeLine={changeLine}
                onExit={() => { setPreview('white'); setTraining(undefined); setFlipped(false) }} />
            : <><SlidersHorizontal className="setup-icon" size={20}/>
                <OpeningPicker key={pickerTarget?.key} initialSelection={pickerTarget} profile={picker} active={inTrainer} onPreview={setPosition} api={api} onStart={start} onColorChange={c => { setPreview(c); setFlipped(false) }} /></>}
          <div className="tip"><BookOpen size={18}/><span>Each move by White or Black counts as one step.</span></div>
        </aside>
      </div>
      </div>
    </main>
  </Navigation>
}
