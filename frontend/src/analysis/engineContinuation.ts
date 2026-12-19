import type { AnalysisApiClient, EngineLine, Evaluation } from '../api'
import type { Continuation } from './Continuation'

/** A move is accepted when it is among the engine's candidates and at most this much worse than the best. */
export const ACCEPTED_LOSS_CP = 50
export const CANDIDATES = 5

export interface MoveJudgement {
  accepted: boolean
  /** The engine's best move in the position (UCI), or '' when the game is over. */
  best: string
  /** Centipawns lost against the best move, from the mover's side. null when the move was not a candidate. */
  loss: number | null
}

/** A mate in n counts as a huge score, nearer mates bigger. */
function centipawns(line: Pick<EngineLine, 'score_cp' | 'mate'>): number {
  if (line.mate !== null) return Math.sign(line.mate) * (100_000 - Math.abs(line.mate) * 100)
  return line.score_cp ?? 0
}

/** 'e7e8' and 'e7e8q' are the same move: the board promotes to a queen by default. */
function sameMove(a: string, b: string): boolean {
  return (a.length === 4 ? a + 'q' : a) === (b.length === 4 ? b + 'q' : b) || a === b
}

/** Judges `uci` against an evaluation of the position before it. Pure, for tests and reuse. */
export function judge(evaluation: Evaluation, uci: string): MoveJudgement {
  const best = evaluation.lines[0]
  if (!best) return { accepted: false, best: '', loss: null }
  const bestMove = best.moves[0]
  const played = evaluation.lines.find(line => sameMove(line.moves[0], uci))
  if (!played) return { accepted: false, best: bestMove, loss: null }
  const whiteToMove = evaluation.fen.split(' ')[1] === 'w'
  const loss = Math.max(0, (centipawns(best) - centipawns(played)) * (whiteToMove ? 1 : -1))
  return { accepted: loss <= ACCEPTED_LOSS_CP, best: bestMove, loss }
}

export class EngineContinuation implements Continuation {
  constructor(private readonly api: Pick<AnalysisApiClient, 'evaluate'>, private readonly depth: number) {}

  async judge(fen: string, move: string): Promise<MoveJudgement> {
    return judge(await this.api.evaluate({ fen, lines: CANDIDATES, depth: this.depth }), move)
  }

  async reply(fen: string): Promise<string | null> {
    const evaluation = await this.api.evaluate({ fen, lines: 1, depth: this.depth })
    return evaluation.lines[0]?.moves[0] ?? null
  }
}
