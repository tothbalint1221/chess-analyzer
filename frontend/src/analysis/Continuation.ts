export type PracticeMode = 'masters' | 'stockfish'

/** Practice after the named opening ends. All moves use UCI notation. */
export interface Continuation {
  prepare?(fen: string): Promise<void>
  judge(fen: string, move: string): Promise<{ accepted: boolean; best: string }>
  reply(fen: string): Promise<string | null>
}
