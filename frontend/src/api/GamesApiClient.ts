import type { Color } from './types'

export type OnlineSource = 'chesscom' | 'lichess'
export type GameImport = { source: 'pgn'; pgn: string; limit: number | null }
  | { source: OnlineSource; username: string; time_classes: string[]; limit: number | null; opponent?: string; color?: Color }
export interface ReviewOptions {
  depth: number
  rules: OnlineSource
}
export interface ReviewStatus {
  status: 'queued' | 'running' | 'done' | 'failed'
  progress: number
}
export interface GameSummary {
  id: string
  source: OnlineSource | 'pgn'
  white: string
  black: string
  white_elo: number | null
  black_elo: number | null
  result: string
  user_color: Color | null
  played_at: string | null
  time_class: string | null
  opening: string | null
  plies: number
  review: ReviewStatus | null
}
export interface SavedGame extends GameSummary {
  clocks?: (number | null)[] | null
  start_fen: string
  moves: string[]
  pgn: string
}
export interface ReviewScore { cp: number | null; mate: number | null }
export interface ReviewMotif {
  kind: 'threat' | 'fork' | 'pin' | 'hanging'
  from: string
  to: string[]
}
export interface ReviewedMove {
  idea?: { kind: 'transposition'; better: string; reply: string | null; completed: number } | null
  motifs?: ReviewMotif[]
  ply: number
  uci: string
  san: string
  before: ReviewScore
  after: ReviewScore
  best: string | null
  label: 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
}
export interface GameReview extends ReviewStatus, ReviewOptions {
  moves: ReviewedMove[]
  accuracy: Record<Color, number> | null
}
export interface GameList { games: GameSummary[]; total: number }
export interface ImportResult { imported: number; skipped: number; games: GameSummary[] }

export interface GamesApiClient {
  importGames(input: GameImport): Promise<ImportResult>
  listGames(limit: number, offset: number): Promise<GameList>
  getGame(id: string): Promise<SavedGame>
  reviewGame(id: string, options: ReviewOptions): Promise<ReviewStatus>
  reviewPending(options: ReviewOptions): Promise<{ queued: number }>
  getReview(id: string): Promise<GameReview>
}
