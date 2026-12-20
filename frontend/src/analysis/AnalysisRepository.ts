import { validateFen } from 'chess.js'
import { ROOT, type MoveTree } from './moveTree'

export interface Snapshot {
  tree: MoveTree
  current: string
  engineBase?: string
}

export interface SavedAnalysis {
  id: string
  name: string
  updated: number
  positions: Snapshot[]
  index: number
}

export interface AnalysisRepository {
  list(): SavedAnalysis[]
  save(item: SavedAnalysis): void
  remove(id: string): void
}

function checkPosition({ tree, current }: Snapshot) {
  const { nodes } = tree
  const seen = new Set<string>()
  const pending = [ROOT]
  while (pending.length) {
    const id = pending.pop()!
    const node = nodes[id]
    if (seen.has(id) || !node || node.id !== id || !validateFen(node.fen).ok ||
        !Array.isArray(node.children) || node.children.some(child => nodes[child]?.parent !== id) ||
        (id === ROOT && node.parent !== null) || typeof node.san !== 'string' ||
        typeof node.uci !== 'string' || (node.comment != null && typeof node.comment !== 'string')) {
      throw new Error('Invalid move tree')
    }
    seen.add(id)
    pending.push(...node.children)
  }
  if (!seen.has(current)) throw new Error('Missing position')
}

export class BrowserAnalysisRepository implements AnalysisRepository {
  private readonly key = 'chess-analyzer.analyses.v1'

  list(): SavedAnalysis[] {
    const items: SavedAnalysis[] = JSON.parse(localStorage.getItem(this.key) ?? '[]')
    for (const item of items) {
      if (!item.id || typeof item.name !== 'string' || !Number.isInteger(item.index) ||
          !item.positions[item.index]) throw new Error('Invalid analysis')
      item.positions.forEach(checkPosition)
    }
    return items
  }

  save(item: SavedAnalysis) {
    const others = this.list().filter(row => row.id !== item.id)
    localStorage.setItem(this.key, JSON.stringify([item, ...others]))
  }

  remove(id: string) {
    localStorage.setItem(this.key, JSON.stringify(this.list().filter(row => row.id !== id)))
  }
}
