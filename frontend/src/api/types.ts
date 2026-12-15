// Shapes of the backend API contract (snake_case, as the server sends them).

export type Color = 'white' | 'black'

export interface LineSummary {
  id: string
  name: string
  moves: number
  variation?: string
  pgn?: string
}

export interface OpeningSummary {
  id: string
  name: string
  lines: LineSummary[]
}

export interface LineDetail extends LineSummary {
  uci: string[]
  variation_ply: number
}

export interface OpeningDetail extends OpeningSummary {
  lines: LineDetail[]
}

export interface StartRequest {
  opening_id: string
  line_id: string
  color: Color
  depth: number
  start_ply?: number
}

export interface StartResponse {
  session_id: string
  fen: string
  bot_move: string | null
  done: boolean
}

export interface MoveResponse {
  correct: boolean
  expected: string
  bot_move: string | null
  fen: string
  done: boolean
}

export interface HintResponse {
  move: string | null
}

/** 'opening:<openingId>', 'variation:<openingId>:<variation name>' or 'line:<openingId>:<lineId>'. */
export type FavoriteKey = string

export interface ProfileResponse {
  id: string
  name: string
  /** null until the first save: then the browser's own settings can be uploaded. */
  settings: Record<string, unknown> | null
  favorites: FavoriteKey[]
}

export interface LineStats {
  opening_id: string
  line_id: string
  color: Color
  attempts: number
  clean: number
  streak: number
  best_streak: number
  /** Five clean runs in a row earned the check; it stays after later mistakes. */
  checked: boolean
  /** How many attempts were partial (from a branch or not to the end). */
  practice: number
  /** ISO time of the last finished run. */
  last_played: string
}

export interface StatsResponse {
  lines: LineStats[]
}
