import { DEFAULT_POSITION } from 'chess.js'
import { expect, test } from 'vitest'
import { PuzzleLine } from './PuzzleLine'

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
