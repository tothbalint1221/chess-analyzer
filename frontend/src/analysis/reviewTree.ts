import { addMoves, createTree, pathTo, ROOT } from './moveTree'

export interface ReviewPosition {
  startFen: string
  moves: string[]
  ply: number
  variation: string[]
  cursor: number
}

/** Keep the main game first, including everything after the selected position. */
export function reviewTree({ startFen, moves, ply, variation, cursor }: ReviewPosition) {
  const main = addMoves(createTree(startFen), ROOT, moves)
  const base = ply ? pathTo(main.tree, main.id)[ply - 1].id : ROOT
  if (!variation.length) return { tree: main.tree, id: base }
  const branch = addMoves(main.tree, base, variation)
  return { tree: branch.tree, id: cursor ? pathTo(branch.tree, branch.id)[ply + cursor - 1].id : base }
}
