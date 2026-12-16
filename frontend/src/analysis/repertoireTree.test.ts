import { expect, test } from 'vitest'
import { cutBranch, exportLines, importLines } from './repertoireTree'
import { ROOT } from './moveTree'

test('saving and pruning a repertoire preserves the other branches and their order', () => {
  const lines = [['e2e4', 'e7e6', 'd2d4'], ['e2e4', 'c7c5'], ['d2d4', 'd7d5']]
  const { tree } = importLines(lines)
  expect(exportLines(tree)).toEqual(lines)
  const cut = cutBranch(tree, ROOT + '/e2e4/e7e6')
  expect(exportLines(cut.tree)).toEqual(lines.slice(1))
  expect(exportLines(tree)).toEqual(lines)
})
