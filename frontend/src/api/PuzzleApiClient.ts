export interface Puzzle {
  id: string
  fen: string
  moves: string[]
  /** UCI moves from the initial position up to fen. Older servers omit this. */
  history_moves?: string[]
  rating: number
  themes: string[]
  source: 'lichess' | 'own' | 'polgar' | 'famous'
  opponent_first?: boolean
}

export interface PuzzleFilter {
  include: 'all' | 'failed' | 'mine'
  rating_min: number
  rating_max: number
  themes: string[]
}

export interface PuzzleCatalog {
  rating: number
  themes: { key: string; count: number; attempts: number; solved: number }[]
}

export interface Attempt {
  solved: boolean
  seconds: number
  hinted: boolean
}

export interface PuzzleScore {
  rating_before: number
  rating_after: number
  delta: number
}

export interface Attempts {
  items: { id: number; puzzle_id: string; solved: boolean; delta: number; rating_after: number; at: string }[]
  next: number | null
}

export interface PuzzleApiClient {
  puzzleThemes(): Promise<PuzzleCatalog>
  nextPuzzle(filter: PuzzleFilter): Promise<Puzzle>
  puzzle(id: string): Promise<Puzzle>
  submitAttempt(id: string, attempt: Attempt): Promise<PuzzleScore>
  puzzleAttempts(before?: number): Promise<Attempts>
}
