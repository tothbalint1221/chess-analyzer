import { Chess, DEFAULT_POSITION } from 'chess.js'
import { expect, test } from 'vitest'
import { material } from './Material'

function play(fen: string, moves: string[]) {
  const chess = new Chess(fen)
  return moves.map(move => ({ san: chess.move(move).san, fen: chess.fen() }))
}

test('captures follow the visible path, including en passant and undo', () => {
  const path = play(DEFAULT_POSITION, ['e4', 'a6', 'e5', 'd5', 'exd6', 'cxd6'])
  expect(material(DEFAULT_POSITION, path)).toEqual({ balance: 0, captured: { white: ['p'], black: ['p'] } })
  expect(material(DEFAULT_POSITION, path.slice(0, -1)).balance).toBe(1)
  expect(material(DEFAULT_POSITION, path.slice(0, -2)).captured.white).toEqual([])
})

test('custom starting material, capture promotion and recapture are independent', () => {
  const fen = '2r1k3/1P6/8/8/8/8/8/4K3 w - - 0 1'
  expect(material(fen, [])).toEqual({ balance: -4, captured: { white: [], black: [] } })
  expect(material(fen, play(fen, ['bxc8=Q+']))).toEqual({ balance: 9, captured: { white: ['r'], black: [] } })
  expect(material(fen, play(fen, ['b8=Q', 'Rxb8']))).toEqual({ balance: -5, captured: { white: [], black: ['q'] } })
})
