import { Chess, DEFAULT_POSITION } from 'chess.js'
import { ApiError } from '../api'
import type { ReviewStatus, SavedGame, ReviewScore } from '../api/GamesApiClient'

export function gameError(e: unknown) {
  if (e instanceof ApiError) {
    if (e.reason === 'no_engine') return 'Stockfish is unavailable. Check your engine installation.'
    if (e.reason === 'rate_limited') return 'Too many requests. Wait a minute before trying again.'
    return e.detail || 'Could not load this game.'
  }
  return 'Could not reach the server. Please try again.'
}

export function running(state?: ReviewStatus | null) {
  return state?.status === 'queued' || state?.status === 'running'
}

export function statusText(state?: ReviewStatus | null) {
  switch (state?.status) {
    case 'done': return 'Reviewed'
    case 'queued': return 'Queued'
    case 'running': return Math.round(state.progress * 100) + '%'
    case 'failed': return 'Failed'
    default: return 'Not reviewed'
  }
}

export function score(value: ReviewScore) {
  if (value.mate === 0) return 'Mate'
  if (value.mate != null) return (value.mate < 0 ? '−' : '') + 'M' + Math.abs(value.mate)
  if (value.cp == null) return '—'
  return (value.cp > 0 ? '+' : '') + (value.cp / 100).toFixed(2)
}

export interface Position {
  fen: string
  uci: string
  san: string
  turn: 'w' | 'b'
  number: number
}

export function clockText(seconds: number) {
  const whole = Math.floor(seconds)
  const pair = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(whole / 3600)
  const time = pair(Math.floor(whole / 60) % 60) + ':' + pair(whole % 60)
  if (hours) return hours + ':' + time
  return seconds < 10 && seconds !== whole ? time + '.' + Math.round((seconds - whole) * 10) : time
}

export function advance(fen: string, uci: string): Position {
  const chess = new Chess(fen)
  const turn = chess.turn()
  const number = chess.moveNumber()
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
  return { fen: chess.fen(), uci: move.lan, san: move.san, turn, number }
}

export function replay(game: Pick<SavedGame, 'moves' | 'start_fen'>): Position[] {
  const start = new Chess(game.start_fen || DEFAULT_POSITION)
  const positions: Position[] = [{ fen: start.fen(), uci: '', san: '', turn: start.turn(), number: start.moveNumber() }]
  for (const move of game.moves) positions.push(advance(positions[positions.length - 1].fen, move))
  return positions
}
