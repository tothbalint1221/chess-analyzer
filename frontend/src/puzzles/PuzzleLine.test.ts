import { DEFAULT_POSITION } from 'chess.js'
import { expect, test } from 'vitest'
import { PuzzleLine } from './PuzzleLine'

test('a solver-first line starts immediately and accepts alternate mates', () => {
  const line = new PuzzleLine({ id: 'direct', source: 'polgar', rating: 0, themes: ['mate'],
    opponent_first: false, fen: '7k/8/5KQ1/8/8/8/8/R7 w - - 0 1', moves: ['g6g7'] })
  expect(line.orientation).toBe('white')
  expect(line.firstTurn).toBe(0)
  expect(line.play(0, 'a1h1').solved).toBe(true)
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
