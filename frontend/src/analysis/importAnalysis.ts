import { Chess } from 'chess.js'
import type { ParsedAnalysis, ParsedMove } from '../api/AnalysisApiClient'
import { createTree, ROOT } from './moveTree'

/** Build privately so that a broken branch never replaces the live analysis. */
export function importAnalysis(input: ParsedAnalysis) {
  const tree = createTree(new Chess(input.start_fen).fen())
  function append(moves: ParsedMove[], from: string) {
    let parent = tree.nodes[from]
    for (const step of moves) {
      const id = parent.id + '/' + step.uci
      if (!tree.nodes[id]) {
        const move = new Chess(parent.fen).move(step.uci)
        parent.children.push(id)
        tree.nodes[id] = {
          id, parent: parent.id, uci: step.uci, san: move.san, fen: move.after,
          ply: parent.ply + 1, children: [], selected: 0,
        }
      }
      const node = tree.nodes[id]
      if (step.comment) node.comment = [node.comment, step.comment].filter(Boolean).join('\n')
      for (const alternative of step.variations) append(alternative, parent.id)
      parent = node
    }
  }
  append(input.moves, ROOT)
  return tree
}

export function moveNumber(parentFen: string) {
  const fields = parentFen.split(' ')
  return fields[5] + (fields[1] === 'w' ? '.' : '…')
}
