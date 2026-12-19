import { useEffect, useMemo, useRef, useState } from 'react'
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
  onAnalyze: (moves: string[]) => void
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
  const list = useRef<HTMLDivElement>(null)
  const playSound = useSound(settings.sound)
  const board = useMemo(() => {
    const position = new Chess()
    for (const move of moves) position.move(move)
    return position
  }, [moves])
  const color = training.settings.color
  const over = board.isGameOver()
  const bot = !over && board.turn() !== color[0]
  const loading = masters && !over && !bot && prepared !== board.fen()
  const busy = !failed && (bot || !!attempt || loading)
  const depth = settings.engine.depth
  const continuation = useMemo<Continuation>(() => masters
    ? new MastersContinuation(api) : new EngineContinuation(api, depth), [api, depth, masters])
  const status = message || (over ? board.isCheckmate() ? 'Checkmate' : 'Draw'
    : bot ? opponent + ' to move' : loading ? 'Looking up master games…' : attempt ? 'Checking move…' : 'Your turn')

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [moves, active])

  useEffect(() => {
    if (!active || failed || (!bot && !attempt && !loading)) return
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
  }, [active, attempt, board, bot, continuation, failed, loading, masters, moves, playSound, ready])

  function play(uci: string, end: number) {
    const next = new Chess(board.fen())
    const move = next.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: 'q' })
    setMessage('')
    setAttempt({ uci: move.lan, fen: next.fen(), ready: end + 450 })
  }

  return <>
    <BoardFrame active busy={busy} done continuing message={status} setWidth={setWidth}
      onRetry={onExit} onHint={onExit} onFlip={onFlip} onSound={onSound} sound={settings.sound}
      onAnalyze={() => onAnalyze(moves)}>
      <div className="player">{orientation === color ? opponent : 'You'}</div>
      {active && <Board orientation={orientation} settings={settings} fen={attempt?.fen ?? board.fen()}
        lastMove={attempt?.uci ?? board.history({ verbose: true }).at(-1)?.lan}
        onMove={busy || failed || over ? undefined : play}/>}
      <div className="player">{orientation === color ? 'You' : opponent}</div>
    </BoardFrame>
    <aside><section className="training continue-session">
      <button className="back" onClick={onExit}><ArrowLeft size={16}/> Back to line</button>
      <div><h2>{opponent} practice</h2><p>{training.names.opening} · {training.names.line}</p>
        {masters && <p>Play one of the most common master moves. The bot plays the most popular reply.</p>}
      </div>
      <div ref={list} className="moves">{moves.map((move, i) =>
        <span key={i}>{i % 2 === 0 && <small>{1 + i / 2}.</small>}{move}</span>)}</div>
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
