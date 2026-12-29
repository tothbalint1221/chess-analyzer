import { MoveTable } from './MoveTable'
import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft } from 'lucide-react'
import type { AnalysisApiClient, Color, MastersApiClient } from '../api'
import type { PracticeMode } from '../analysis/Continuation'
import { MastersContinuation, mastersMessage } from '../analysis/MastersContinuation'
import { EngineContinuation, type Continuation } from '../analysis'
import type { Settings } from '../settings'
import { soundForMove, useSound } from '../sound'
import { BoardFrame } from './BoardFrame'
import { Board } from './Board'
import type { Training } from '../training/types'

interface Props {
  api: AnalysisApiClient & MastersApiClient
  mode: PracticeMode
  engineAvailable: boolean
  training: Training
  active: boolean
  settings: Settings
  orientation: Color
  onAnalyze: (moves: string[], ply: number) => void
  onExit: () => void
  onSound: () => void
  onFlip: () => void
  setWidth: (value: number) => void
}

export function StockfishPractice({ api, mode, engineAvailable, training, active, settings, orientation, onAnalyze, onExit, onSound, onFlip, setWidth }: Props) {
  const [source, setSource] = useState(mode)
  const [prepared, setPrepared] = useState<string>()
  const masters = source === 'masters'
  const opponent = masters ? 'Lichess Masters' : 'Stockfish'
  const [moves, setMoves] = useState(training.moves)
  const [attempt, setAttempt] = useState<{ uci: string; fen: string; ready: number }>()
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(() => performance.now() + 450)
  const [view, setView] = useState<number>()
  const playSound = useSound(settings.sound)
  const board = useMemo(() => {
    const position = new Chess()
    for (const move of moves) position.move(move)
    return position
  }, [moves])
  /** While an earlier ply is shown the game is paused: no bot reply and no move input. */
  const reviewing = view !== undefined && view < moves.length
  const shown = reviewing ? view : moves.length
  const past = useMemo(() => {
    if (!reviewing) return undefined
    const position = new Chess()
    for (const move of moves.slice(0, shown)) position.move(move)
    return { fen: position.fen(), last: position.history({ verbose: true }).at(-1)?.lan }
  }, [moves, reviewing, shown])
  const color = training.settings.color
  const over = board.isGameOver()
  const bot = !over && board.turn() !== color[0]
  const loading = masters && !over && !bot && prepared !== board.fen()
  const busy = !failed && (bot || !!attempt || loading)
  const depth = settings.engine.depth
  const continuation = useMemo<Continuation>(() => masters
    ? new MastersContinuation(api) : new EngineContinuation(api, depth), [api, depth, masters])
  const status = reviewing ? 'Reviewing move ' + shown + ' of ' + moves.length + ' · press → or End to continue'
    : message || (over ? board.isCheckmate() ? 'Checkmate' : 'Draw'
    : bot ? opponent + ' to move' : loading ? 'Looking up master games…' : attempt ? 'Checking move…' : 'Your turn')

  useEffect(() => {
    if (!active || reviewing || failed || (!bot && !attempt && !loading)) return
    let cancelled = false
    let timer: number | undefined
    const fen = board.fen()
    async function evaluate() {
      try {
        if (loading) {
          await continuation.prepare?.(fen)
          if (!cancelled) setPrepared(fen)
        } else if (attempt) {
          const result = await continuation.judge(fen, attempt.uci)
          if (cancelled) return
          setAttempt(undefined)
          if (!result.accepted) {
            setMessage('Try ' + new Chess(fen).move(result.best).san + ' instead.')
            playSound('error')
            return
          }
          setReady(attempt.ready)
          setMoves([...moves, new Chess(fen).move(attempt.uci).san])
          playSound(soundForMove(fen, attempt.uci))
        } else {
          const reply = await continuation.reply(fen)
          if (cancelled) return
          if (!reply) { setFailed(true); setMessage('No engine reply available.'); return }
          const san = new Chess(fen).move(reply).san
          timer = window.setTimeout(() => {
            setMoves([...moves, san])
            playSound(soundForMove(fen, reply))
          }, Math.max(0, ready - performance.now()))
        }
      } catch (error) {
        if (!cancelled) {
          setAttempt(undefined)
          setFailed(true)
          setMessage(masters ? mastersMessage(error) : 'Stockfish unavailable. Retry or return to the line.')
        }
      }
    }
    void evaluate()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [active, attempt, board, bot, continuation, failed, loading, masters, moves, playSound, ready, reviewing])

  function seek(ply: number) {
    const target = Math.max(0, Math.min(moves.length, ply))
    setView(target === moves.length ? undefined : target)
    // Returning to the live position must not make the bot answer instantly.
    if (target === moves.length) setReady(performance.now() + 450)
  }

  useEffect(() => {
    if (!active) return
    const keys: Record<string, number> = {
      ArrowLeft: shown - 1, ArrowRight: shown + 1, ArrowUp: 0, Home: 0, ArrowDown: moves.length, End: moves.length,
    }
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || !Object.hasOwn(keys, event.key)) return
      // The board resize handle keeps the arrow keys for itself.
      if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea,[contenteditable],.resize-board')) return
      event.preventDefault()
      seek(keys[event.key])
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  function play(uci: string, end: number) {
    const next = new Chess(board.fen())
    const move = next.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    setMessage('')
    setAttempt({ uci: move.lan, fen: next.fen(), ready: end + 450 })
  }

  return <>
    <BoardFrame active busy={busy} done continuing message={status} setWidth={setWidth}
      onRetry={onExit} onHint={onExit} onFlip={onFlip} onSound={onSound} sound={settings.sound}
      onAnalyze={() => onAnalyze(moves, shown)}>
      <div className="player">{orientation === color ? opponent : 'You'}</div>
      {active && <Board orientation={orientation} settings={settings}
        fen={past?.fen ?? attempt?.fen ?? board.fen()}
        lastMove={past ? past.last : attempt?.uci ?? board.history({ verbose: true }).at(-1)?.lan}
        onMove={reviewing || busy || failed || over ? undefined : play}/>}
      <div className="player">{orientation === color ? 'You' : opponent}</div>
    </BoardFrame>
    <aside><section className="training continue-session">
      <button className="back" onClick={onExit}><ArrowLeft size={16}/> Back to line</button>
      <div><h2>{opponent} practice</h2><p>{training.names.opening} · {training.names.line}</p>
        {masters && <p>Play one of the most common master moves. The bot plays the most popular reply.</p>}
      </div>
      <MoveTable moves={moves} ply={shown} onSelect={seek}/>
      <div className={message ? 'notice warning' : 'notice'} role="status">{status}</div>
      {failed && masters && engineAvailable && <button className="primary" onClick={() => {
        setSource('stockfish')
        setMessage('')
        setFailed(false)
        setReady(performance.now() + 450)
      }}>Continue with Stockfish</button>}
      {failed && <button onClick={() => { setMessage(''); setFailed(false) }}>Retry</button>}
      <p>Extra practice does not affect your stats.</p>
    </section></aside>
  </>
}
