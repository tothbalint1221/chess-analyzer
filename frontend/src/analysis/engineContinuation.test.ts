import { expect, test } from 'vitest'
import { EngineContinuation, judge } from './engineContinuation'

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const lines = [
  { score_cp: 30, mate: null, moves: ['c7c5'] },
  { score_cp: 45, mate: null, moves: ['e7e6'] },
  { score_cp: 120, mate: null, moves: ['g7g5'] },
]

test('practice accepts a strong alternative but plays the top engine reply', async () => {
  const practice = new EngineContinuation({
    evaluate: async request => ({ ...request, lines: lines.slice(0, request.lines) }),
  }, 10)

  expect((await practice.judge(BLACK_TO_MOVE, 'e7e6')).accepted).toBe(true)
  expect(await practice.reply(BLACK_TO_MOVE)).toBe('c7c5')
})

test('judges from the side to move: Black accepts a move up to 50 centipawns worse than the best', () => {
  const evaluation = { fen: BLACK_TO_MOVE, depth: 10, lines }

  expect(judge(evaluation, 'c7c5')).toEqual({ accepted: true, best: 'c7c5', loss: 0 })
  expect(judge(evaluation, 'e7e6')).toEqual({ accepted: true, best: 'c7c5', loss: 15 })
  expect(judge(evaluation, 'g7g5')).toEqual({ accepted: false, best: 'c7c5', loss: 90 })
  expect(judge(evaluation, 'a7a6')).toEqual({ accepted: false, best: 'c7c5', loss: null })
})

test('a mate beats any score, and a promotion without a piece letter means a queen', () => {
  const fen = '8/P7/8/8/8/8/8/k6K w - - 0 1'
  const evaluation = { fen, depth: 10, lines: [{ score_cp: null, mate: 3, moves: ['a7a8q'] }, { score_cp: 900, mate: null, moves: ['h1g2'] }] }

  expect(judge(evaluation, 'a7a8')).toMatchObject({ accepted: true, loss: 0 })
  expect(judge(evaluation, 'h1g2').accepted).toBe(false)
})
