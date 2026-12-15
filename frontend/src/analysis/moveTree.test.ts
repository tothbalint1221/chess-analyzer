import { expect, test } from 'vitest'
import { addMove, addMoves, createTree, currentLine, last, next, ROOT } from './moveTree'

test('a branch keeps the old line, and → follows the branch visited last', () => {
  let { tree, id: e4 } = addMove(createTree(), ROOT, 'e2e4')!
  ;({ tree } = addMoves(tree, e4, ['e7e5', 'g1f3']))
  const sicilian = addMove(tree, e4, 'c7c5')!
  tree = sicilian.tree

  expect(tree.nodes[e4].children).toHaveLength(2)
  expect(next(tree, e4)).toBe(sicilian.id)
  expect(currentLine(tree, ROOT).map(node => node.san)).toEqual(['e4', 'c5'])

  const again = addMove(tree, e4, 'e7e5')!
  expect(Object.keys(again.tree.nodes)).toHaveLength(Object.keys(tree.nodes).length)
  expect(currentLine(again.tree, ROOT).map(node => node.san)).toEqual(['e4', 'e5', 'Nf3'])
  expect(again.tree.nodes[last(again.tree, ROOT)].san).toBe('Nf3')
})

test('illegal moves are refused and a pawn on the last rank becomes a queen', () => {
  expect(addMove(createTree(), ROOT, 'e2e5')).toBeNull()

  const promotion = addMove(createTree('8/P7/8/8/8/8/8/k6K w - - 0 1'), ROOT, 'a7a8')!
  expect(promotion.tree.nodes[promotion.id].san).toBe('a8=Q+')
})
