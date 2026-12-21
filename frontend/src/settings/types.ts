import type { ReviewOptions } from '../api/GamesApiClient'

export type Theme = 'dark' | 'light' | 'system'
export type BoardStyleId = 'gray' | 'brown' | 'green' | 'blue' | 'walnut'
export type PieceSet = 'classic' | 'modern'
export type Movement = 'jump' | 'slide'

export interface Shortcuts {
  flip: string
  restart: string
  hint: string
}

export interface EngineSettings {
  /** Analyse with Stockfish on the analysis page. */
  enabled: boolean
  /** Continuations shown, 1–5. */
  lines: number
  /** Search depth, 5–30. */
  depth: number
  showLines: boolean
  /** The numeric bar left of the board. Alone it needs only a light analysis (1 line, depth ≤ 8). */
  evalBar: boolean
  bestMoveArrow: boolean
}

export const ENGINE_LIMITS = { lines: [1, 5], depth: [5, 30] } as const

export interface Settings {
  theme: Theme
  /** Highlight color as #rrggbb. */
  accent: string
  boardStyle: BoardStyleId
  pieces: PieceSet
  coordinates: boolean
  highlights: boolean
  arrows: boolean
  puzzleHints: boolean
  movement: Movement
  /** Play sound cues. The speaker button mutes all of them at once. */
  sound: boolean
  reviewRules: ReviewOptions['rules']
  showMoveLabels: boolean
  figurineNotation: boolean
  moveAnimations: boolean
  shortcuts: Shortcuts
  engine: EngineSettings
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: '#d00525',
  boardStyle: 'gray',
  pieces: 'classic',
  coordinates: true,
  highlights: true,
  arrows: true,
  puzzleHints: true,
  movement: 'jump',
  sound: true,
  reviewRules: 'chesscom',
  showMoveLabels: true,
  figurineNotation: true,
  moveAnimations: true,
  shortcuts: { flip: 'f', restart: 'r', hint: 'h' },
  engine: { enabled: true, lines: 3, depth: 10, showLines: true, evalBar: true, bestMoveArrow: false },
}

/** Every board style in one place. A new style = a new entry here + its [data-board] CSS. */
export const BOARD_STYLES: { id: BoardStyleId; name: string }[] = [
  { id: 'gray', name: 'Gray' },
  { id: 'brown', name: 'Brown' },
  { id: 'green', name: 'Green' },
  { id: 'blue', name: 'Blue' },
  { id: 'walnut', name: 'Walnut' },
]
