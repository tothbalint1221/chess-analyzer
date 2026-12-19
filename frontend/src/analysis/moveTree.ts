import { Chess, DEFAULT_POSITION } from 'chess.js'

/** One position in the analysis. The root is the start position and has no move. */
export interface TreeNode {
  id: string
  parent: string | null
  /** The move that led here (UCI), empty at the root. */
  uci: string
  san: string
  comment?: string
  fen: string
  ply: number
  children: string[]
  /** Which child → and ↓ follow: the one visited last. */
  selected: number
}

/** All analysed moves with their branches. Immutable: every change returns a new tree. */
export interface MoveTree {
  nodes: Record<string, TreeNode>
}

export const ROOT = 'root'

export function createTree(fen = DEFAULT_POSITION): MoveTree {
  return { nodes: { [ROOT]: { id: ROOT, parent: null, uci: '', san: '', fen, ply: 0, children: [], selected: 0 } } }
}

/** Plays `uci` after `parentId`. An existing branch with the same move is reused.
 *  Returns null for an illegal move. A pawn reaching the last rank becomes a queen unless the move says otherwise. */
export function addMove(tree: MoveTree, parentId: string, uci: string): { tree: MoveTree; id: string } | null {
  const parent = tree.nodes[parentId]
  const game = new Chess(parent.fen)
  let move
  try {
    move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
  } catch {
    return null
  }
  const played = move.from + move.to + (move.promotion ?? '')
  const id = `${parentId}/${played}`
  if (tree.nodes[id]) return { tree: select(tree, id), id }
  const node: TreeNode = {
    id, parent: parentId, uci: played, san: move.san, fen: game.fen(), ply: parent.ply + 1, children: [], selected: 0,
  }
  const nodes = { ...tree.nodes, [id]: node, [parentId]: { ...parent, children: [...parent.children, id] } }
  return { tree: select({ nodes }, id), id }
}

/** Plays several moves in a row; stops at the first illegal one. */
export function addMoves(tree: MoveTree, parentId: string, moves: string[]): { tree: MoveTree; id: string } {
  let result = { tree, id: parentId }
  for (const uci of moves) {
    const next = addMove(result.tree, result.id, uci)
    if (!next) break
    result = next
  }
  return result
}

/** Marks the way to `id` as the one → and ↓ follow. */
export function select(tree: MoveTree, id: string): MoveTree {
  const nodes = { ...tree.nodes }
  let node = nodes[id]
  while (node.parent !== null) {
    const parent = nodes[node.parent]
    const index = parent.children.indexOf(node.id)
    if (parent.selected !== index) nodes[parent.id] = { ...parent, selected: index }
    node = nodes[node.parent]
  }
  return { nodes }
}

/** The nodes from the first move to `id`. */
export function pathTo(tree: MoveTree, id: string): TreeNode[] {
  const path = []
  for (let node = tree.nodes[id]; node.parent !== null; node = tree.nodes[node.parent]) path.unshift(node)
  return path
}

/** The selected child of `id`, if any. */
export function next(tree: MoveTree, id: string): string | undefined {
  const node = tree.nodes[id]
  return node.children[node.selected] ?? node.children[0]
}

/** Follows the selected children to the last move. */
export function last(tree: MoveTree, id: string): string {
  let current = id
  for (let child = next(tree, current); child; child = next(tree, current)) current = child
  return current
}

/** The line shown in the move list: the root to `id`, then on along the selected children. */
export function currentLine(tree: MoveTree, id: string): TreeNode[] {
  return pathTo(tree, last(tree, id))
}
