import { Chess, DEFAULT_POSITION } from 'chess.js'
import { expect, test } from 'vitest'
import { reviewTree } from '../analysis/reviewTree'
import { currentLine } from '../analysis/moveTree'
import { PuzzleLine } from './PuzzleLine'

test('a solver-first line starts immediately and accepts alternate mates', () => {
  const line = new PuzzleLine({ id: 'direct', source: 'polgar', rating: 0, themes: ['mate'],
    opponent_first: false, fen: '7k/8/5KQ1/8/8/8/8/R7 w - - 0 1', moves: ['g6g7'] })
  expect(line.orientation).toBe('white')
  expect(line.firstTurn).toBe(0)
  expect(line.play(0, 'a1h1').solved).toBe(true)
  expect(line.analysis(1, { index: 0, lastMove: 'a1h1' }).moves).toEqual(['a1h1'])
})

test('analysis joins game history, opponent move and revealed solution at the viewed position', () => {
  const game = new Chess()
  const history_moves = ['e2e4', 'e7e5', 'g1f3']
  history_moves.forEach(move => game.move(move))
  const moves = ['b8c6', 'f1b5', 'a7a6', 'b5a4']
  const line = new PuzzleLine({ id: 'api', source: 'lichess', fen: game.fen(),
    history_moves, moves, rating: 1200, themes: [] })
  for (const [viewed, position] of line.positions.entries()) {
    const { tree, id } = reviewTree(line.analysis(viewed))
    expect(tree.nodes[id].fen).toBe(position.fen)
    expect(currentLine(tree, id).map(node => node.uci)).toEqual([...history_moves, ...moves])
  }
  const attempt = line.analysis(1, { index: 1, lastMove: 'd2d4' })
  expect(attempt.moves).toEqual([...history_moves, 'b8c6', 'd2d4'])
  expect(attempt.ply).toBe(4)
})

test('missing, illegal or unrelated history falls back to the puzzle position', () => {
  const fen = new Chess().move('e4').after
  for (const history_moves of [undefined, [], ['e2e5'], ['d2d4']]) {
    const line = new PuzzleLine({ id: 'local', source: 'lichess', fen, history_moves,
      moves: ['e7e5', 'g1f3'], rating: 1200, themes: [] })
    expect(line.analysis(1)).toMatchObject({ startFen: fen, moves: ['e7e5', 'g1f3'], ply: 1 })
  }
})

test('the opening move belongs to the opponent and incorrect tries leave the sequence intact', () => {
  const line = new PuzzleLine({ id: 'a', source: 'lichess', rating: 1000, themes: ['short', 'mateIn1'],
    fen: DEFAULT_POSITION, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] })
  expect(line.orientation).toBe('black')
  expect(line.idea).toBe('Mate In 1')
  expect(line.play(1, 'd7d5').correct).toBe(false)
  expect(line.play(1, 'e7e5')).toMatchObject({ correct: true, solved: false })
  expect(line.play(3, 'd8h4').solved).toBe(true)
})

test('an alternative checkmate solves the puzzle', () => {
  const line = new PuzzleLine({ id: 'b', source: 'lichess', rating: 800, themes: ['mate'],
    fen: '7k/p7/5KQ1/8/8/8/8/R7 b - - 0 1', moves: ['a7a6', 'g6g7'] })
  expect(line.play(1, 'a1h1').solved).toBe(true)
})
