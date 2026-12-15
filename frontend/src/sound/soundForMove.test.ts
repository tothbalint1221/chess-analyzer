import { expect, test } from 'vitest'
import { soundForMove } from './soundForMove'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

test('tells a plain move, a capture and castling apart', () => {
  expect(soundForMove(START, 'e2e4')).toBe('move')
  expect(soundForMove('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5')).toBe('capture')
  expect(soundForMove('rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1g1')).toBe('castle')
})
