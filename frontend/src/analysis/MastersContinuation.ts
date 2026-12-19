import { ApiError, type MastersApiClient } from '../api'
import type { Continuation } from './Continuation'

export class NoMasterGames extends Error {}

export function mastersMessage(error: unknown): string {
  if (error instanceof NoMasterGames) return 'No master games found for this position.'
  if (error instanceof ApiError) {
    if (error.reason === 'no_token') return 'Lichess Masters needs a token on the server.'
    if (error.reason === 'rate_limited') return 'Lichess request limit reached. Try again in a minute.'
  }
  return 'Lichess Masters is unavailable. Try again later.'
}

export class MastersContinuation implements Continuation {
  // Keep the current position ready for retries without asking the server again.
  private current?: { fen: string; moves: Promise<string[]> }

  constructor(private readonly api: MastersApiClient) {}

  private candidates(fen: string): Promise<string[]> {
    if (this.current?.fen === fen) return this.current.moves
    const moves = this.api.getMasters(fen).then(position => {
      if (!position.moves.length) throw new NoMasterGames()
      return position.moves.map(move => move.uci)
    }).catch(error => {
      if (this.current?.moves === moves) this.current = undefined
      throw error
    })
    this.current = { fen, moves }
    return moves
  }

  async prepare(fen: string) {
    await this.candidates(fen)
  }

  async judge(fen: string, move: string) {
    const moves = await this.candidates(fen)
    return { accepted: moves.includes(move), best: moves[0] }
  }

  async reply(fen: string) {
    return (await this.candidates(fen))[0]
  }
}
