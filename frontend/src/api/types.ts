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
  /** True for one of the player's own repertoires. */
  custom?: boolean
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

export interface RecognizedOpening {
  opening_id: string
  opening_name: string
  line_id: string
  line_name: string
  /** The ply of the named position along the moves. */
  ply: number
}

export interface OpeningRecognition {
  opening: RecognizedOpening | null
}

export interface EngineStatus {
  available: boolean
  name: string | null
}

export interface EvaluateRequest {
  fen: string
  /** 1–5 */
  lines: number
  /** 1–30 */
  depth: number
}

/** White's point of view: centipawns, or moves to mate (negative: Black mates). One of them is null. */
export interface EngineLine {
  score_cp: number | null
  mate: number | null
  moves: string[]
}

export interface Evaluation {
  fen: string
  depth: number
  /** Best first. Empty when the game is over. */
  lines: EngineLine[]
}

export interface RepertoireInput {
  name: string
  /** Each line: UCI moves from the start position. */
  lines: string[][]
}

export interface Repertoire extends RepertoireInput {
  id: string
  /** ISO time. */
  created_at: string
  updated_at: string
}
