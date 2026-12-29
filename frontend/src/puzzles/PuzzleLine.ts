import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { ReviewPosition } from '../analysis/reviewTree'
import type { Puzzle } from '../api/PuzzleApiClient'

export function themeName(key: string) {
  const name = key.replace(/([a-z])([A-Z0-9])/g, '$1 $2')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

const generic = new Set(['short', 'long', 'veryLong', 'oneMove', 'opening', 'middlegame', 'endgame', 'advantage', 'crushing', 'equality'])

export class PuzzleLine {
  readonly firstTurn: number
  readonly orientation: 'white' | 'black'
  readonly positions: { fen: string; lastMove?: string; san?: string; mate?: boolean }[]
  readonly idea: string

  constructor(readonly puzzle: Puzzle) {
    const chess = new Chess(puzzle.fen)
    this.firstTurn = puzzle.opponent_first === false ? 0 : 1
    const solverIsWhite = (chess.turn() === 'w') === (this.firstTurn === 0)
    this.orientation = solverIsWhite ? 'white' : 'black'
    this.positions = [{ fen: chess.fen() }]
    for (const move of puzzle.moves) {
      const played = chess.move(move)
      this.positions.push({ fen: played.after, lastMove: played.lan, san: played.san, mate: played.san.endsWith('#') })
    }
    if (puzzle.moves.length <= this.firstTurn || (puzzle.moves.length - this.firstTurn) % 2 !== 1)
      throw new Error('Incomplete puzzle')
    const theme = puzzle.themes.find(key => !generic.has(key))
    this.idea = theme ? themeName(theme) : 'Look for checks, captures and threats.'
  }

  private verifiedHistory(): string[] {
    const history = this.puzzle.history_moves
    if (!history?.length) return []
    const game = new Chess()
    try {
      for (const move of history) {
        if (game.move(move).lan !== move) return []
      }
    } catch {
      return []
    }
    return game.fen() === this.positions[0].fen ? history : []
  }

  analysis(viewed: number, attempt?: { index: number; lastMove: string }): ReviewPosition {
    const history = this.verifiedHistory()
    const line = attempt
      ? [...this.puzzle.moves.slice(0, attempt.index), attempt.lastMove]
      : this.puzzle.moves
    return {
      startFen: history.length ? DEFAULT_POSITION : this.puzzle.fen,
      moves: [...history, ...line], ply: history.length + viewed, variation: [], cursor: 0,
    }
  }

  play(index: number, uci: string) {
    const chess = new Chess(this.positions[index].fen)
    const played = chess.move(uci)
    const mate = chess.isCheckmate()
    const correct = mate || played.lan === this.puzzle.moves[index]
    return {
      correct, solved: correct && (mate || index + 1 === this.puzzle.moves.length),
      fen: played.after, lastMove: played.lan, mate,
    }
  }
}
