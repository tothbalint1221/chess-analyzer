import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowDownUp, BookOpen, Bot, UserRound, SlidersHorizontal } from 'lucide-react'
import { HttpApiClient, type Color, type StartRequest, type StartResponse } from './api'
import { Board } from './components/Board'
import { TrainingPanel, type Training } from './components/TrainingPanel'
import { OpeningPicker } from './pages/OpeningPicker'
import { SettingsPage } from './pages/SettingsPage'
import { LocalStorageSettingsStore, useSettings } from './settings'
import './style.css'

const store = new LocalStorageSettingsStore()

const api = new HttpApiClient()

export function App() {
  const { settings, update } = useSettings(store)
  const [preferences, setPreferences] = useState(false)
  const [training, setTraining] = useState<Training>()
  const [busy, setBusy] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [preview, setPreview] = useState<Color>('white')
  const color = training?.settings.color ?? preview
  const orientation = flipped ? (color === 'white' ? 'black' : 'white') : color

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (preferences || busy || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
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

  async function nextLine() {
    if (!training || busy) return
    setBusy(true)
    try {
      const opening = (await api.getOpenings()).find(item => item.id === training.settings.opening_id)
      if (!opening?.lines.length) throw new Error()
      const current = opening.lines.findIndex(line => line.id === training.settings.line_id)
      const next = opening.lines[(current + 1) % opening.lines.length]
      const request = { ...training.settings, line_id: next.id, depth: Math.min(next.moves, 20) }
      start(await api.startTraining(request), request, { opening: opening.name, line: next.name })
    } catch {
      setTraining({ ...training, feedback: 'Could not load the next line.' })
    } finally {
      setBusy(false)
    }
  }

  function start(state: StartResponse, settings: StartRequest, names: Training['names']) {
    const first = state.bot_move
    window.scrollTo(0, 0)
    setFlipped(false)
    setTraining({
      state, settings,
      names,
      moves: first ? [new Chess().move(first).san] : [],
      lastMove: first ?? undefined,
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

  async function play(move: string) {
    if (!training || busy || training.state.done) return
    const { state, moves } = training
    setBusy(true)
    try {
      const result = await api.playMove(state.session_id, move)
      const board = new Chess(state.fen)
      if (!result.correct) {
        setTraining({ ...training, feedback: 'Try ' + board.move(result.expected).san + ' instead.' })
        return
      }
      const next = [...moves, board.move(move).san]
      if (result.bot_move) next.push(board.move(result.bot_move).san)
      setTraining({
        ...training, moves: next, feedback: undefined, hint: undefined, hintName: undefined,
        state: { ...state, ...result }, lastMove: result.bot_move ?? move,
      })
    } catch {
      setTraining({ ...training, feedback: 'Move could not be confirmed. Restart the line.' })
    } finally {
      setBusy(false)
    }
  }

  function player(isYou: boolean) {
    return <div className="player">
      {isYou ? <UserRound size={17}/> : <Bot size={19}/>}
      {isYou ? 'You' : 'Book bot'}
      {training && <small>{isYou === (color === 'white') ? 'White' : 'Black'}</small>}
    </div>
  }

  return <>
    <header><div className="nav"><div className="brand">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <path fill="currentColor" d="M5 29v-3h22v3zm2-5c0-6 10-7 11-14l-9 8-5-3 7-10V1l6 3c9 2 10 12 9 20z"/>
        <circle cx="12" cy="9" r="1.4" fill="#121619"/>
      </svg>chess-analyzer
    </div>
      <nav aria-label="Main">
        <button aria-current={!preferences ? 'page' : undefined} onClick={() => setPreferences(false)}>Opening trainer</button>
        <button aria-current={preferences ? 'page' : undefined} onClick={() => setPreferences(true)}>Settings</button>
      </nav>
    </div></header>
    <main>
      {preferences && <SettingsPage settings={settings} update={update} />}
      <div hidden={preferences}>
      <div className="heading"><h1>Opening trainer</h1>
        <button className="flip" onClick={() => setFlipped(!flipped)}><ArrowDownUp size={16}/> Flip board</button>
      </div>
      <div className="workspace">
        <div className="table">
          {player(flipped)}
          {!preferences && <Board
            settings={settings}
            hint={training?.hint}
            orientation={orientation}
            fen={training?.state.fen}
            lastMove={training?.lastMove}
            onMove={training && !training.state.done && !busy ? play : undefined}
          />}
          {player(!flipped)}
        </div>
        <aside>
          {training
            ? <TrainingPanel training={training} busy={busy} onRestart={restart} onHint={toggleHint} onNext={nextLine}
                onExit={() => { setPreview('white'); setTraining(undefined); setFlipped(false) }} />
            : <><SlidersHorizontal className="setup-icon" size={20}/>
                <OpeningPicker api={api} onStart={start} onColorChange={c => { setPreview(c); setFlipped(false) }} /></>}
          <div className="tip"><BookOpen size={18}/><span>Each move by White or Black counts as one step.</span></div>
        </aside>
      </div>
      </div>
    </main>
  </>
}
