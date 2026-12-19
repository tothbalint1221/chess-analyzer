import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Chess } from 'chess.js'
import type { AnalysisApiClient, ApiClient, StartRequest, StartResponse } from '../api'
import { soundForMove, type SoundEvent } from '../sound'
import { LinePreview } from './catalog'
import { neighbourLines, type LineRef, type NeighbourLines } from './lineNavigation'
import type { Training } from './types'

const BOT_DELAY_MS = 450

interface PendingReply {
  readyAt: number
  final: Training
  before: string
}

type TrainingApi = Pick<ApiClient, 'getOpenings' | 'startTraining' | 'playMove' | 'getHint'>
  & Pick<AnalysisApiClient, 'getEngine'>

export function useTraining(
  api: TrainingApi,
  [training, setTraining]: [Training | undefined, Dispatch<SetStateAction<Training | undefined>>],
  sound: (event: SoundEvent) => void,
  onStart: () => void,
) {
  const [canContinue, setCanContinue] = useState(false)
  const [engineAvailable, setEngineAvailable] = useState(false)
  const [requesting, setBusy] = useState(false)
  const [reply, setReply] = useState<PendingReply>()
  const [neighbours, setNeighbours] = useState<NeighbourLines>({})
  const busy = requesting || !!reply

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
  const completed = training?.state.done ? training.state : undefined
  const group = training?.names.group
  useEffect(() => {
    setCanContinue(false)
    setEngineAvailable(false)
    if (!completed || !selected) return
    let active = true
    const catalog = group ? Promise.resolve([group]) : api.getOpenings()
    catalog.then(openings => {
      if (!active) return
      setNeighbours(neighbourLines(openings, selected.opening_id, selected.line_id))
      const line = openings.find(o => o.id === selected.opening_id)?.lines.find(l => l.id === selected.line_id)
      if (line?.moves === selected.depth && !new Chess(completed.fen).isGameOver()) {
        setCanContinue(true)
        api.getEngine().then(engine => { if (active) setEngineAvailable(engine.available) })
          .catch(() => { if (active) setEngineAvailable(false) })
      }
    }).catch(() => {
      if (active) setTraining(t => t && { ...t, feedback: 'Could not load adjacent lines.' })
    })
    return () => { active = false }
  }, [api, completed, group, selected])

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
    onStart()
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

  function reset() {
    setTraining(undefined)
    setReply(undefined)
  }

  return { busy, waiting: !!reply, neighbours, canContinue, engineAvailable, start, play, restart, changeLine, toggleHint, reset }
}
