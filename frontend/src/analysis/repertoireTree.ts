import { Chess } from 'chess.js'
import { createTree, last, ROOT, type MoveTree } from './moveTree'

/** Only leaves are stored. Shared prefixes become a single path again on load. */
export function exportLines(tree: MoveTree): string[][] {
  const result: string[][] = []
  function visit(id: string, moves: string[]) {
    const node = tree.nodes[id]
    if (id !== ROOT && !node.children.length) result.push(moves)
    for (const child of node.children) visit(child, [...moves, tree.nodes[child].uci])
  }
  visit(ROOT, [])
  return result
}

export function importLines(lines: string[][]) {
  // Build into a private tree to avoid copying the entire node map for every move.
  const tree = createTree()
  for (const line of lines) {
    let parent = tree.nodes[ROOT]
    for (const uci of line) {
      const id = parent.id + '/' + uci
      if (!tree.nodes[id]) {
        const move = new Chess(parent.fen).move(uci)
        parent.children.push(id)
        tree.nodes[id] = {
          id, uci, san: move.san, fen: move.after, parent: parent.id,
          ply: parent.ply + 1, children: [], selected: 0,
        }
      }
      parent = tree.nodes[id]
    }
  }
  return { tree, id: last(tree, ROOT) }
}

/** Remove this move and its descendants without touching sibling variations. */
export function cutBranch(tree: MoveTree, id: string) {
  const parentId = tree.nodes[id].parent
  if (!parentId) return { tree, id }
  const parent = tree.nodes[parentId]
  const nodes = { ...tree.nodes }
  function remove(key: string) {
    for (const child of nodes[key].children) remove(child)
    delete nodes[key]
  }
  remove(id)
  nodes[parentId] = { ...parent, children: parent.children.filter(key => key !== id), selected: 0 }
  return { tree: { nodes }, id: parentId }
}
