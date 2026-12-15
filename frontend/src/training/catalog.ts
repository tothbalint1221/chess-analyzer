import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { LineDetail, LineSummary, OpeningSummary } from '../api'

export function notation(index: number, san: string) {
  return Math.floor(index / 2 + 1) + (index % 2 ? '... ' : '. ') + san
}

export function movesOf(line: LineSummary) {
  return (line.pgn ?? '').replace(/\d+\.+/g, ' ').trim().split(/\s+/).filter(Boolean)
}

function normalized(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\d+\.+/g, '').replace(/[+#]/g, '').trim().replace(/\s+/g, ' ')
}

export class OpeningIndex {
  private entries
  constructor(readonly openings: OpeningSummary[]) {
    this.entries = openings.flatMap(opening => opening.lines.map(line => ({
      opening, line, text: normalized([opening.name, line.name, line.pgn].join(' ')),
    })))
  }

  search(query: string) {
    const term = normalized(query)
    return term ? this.entries.filter(entry => entry.text.includes(term)) : []
  }
}

export class LinePreview {
  readonly positions = [{ fen: DEFAULT_POSITION, lastMove: '', san: '' }]
  constructor(uci: string[]) {
    const board = new Chess()
    for (const move of uci) {
      const { after, san } = board.move(move)
      this.positions.push({ fen: after, lastMove: move, san })
    }
  }
}

export interface Branch {
  lines: LineDetail[]
  ply: number
  label: string
  children: Branch[]
}

// Compress forced continuations, retaining shorter named lines at internal nodes.
export function branches(lines: LineDetail[], offset = 0): Branch[] {
  const groups = new Map<string, LineDetail[]>()
  for (const line of lines) {
    const key = line.uci[offset] ?? line.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(line)
  }
  return Array.from(groups.values(), group => {
    const first = group[0]
    const moves = movesOf(first)
    let ply = Math.min(offset + 1, first.moves)
    while (ply < first.moves && group.every(l => l.uci[ply] === first.uci[ply])) ply++
    const leaf = group.length === 1
    const index = leaf && offset >= first.moves ? first.moves - 1 : offset
    const label = notation(index, moves[index])
    return { lines: group, ply, label, children: leaf ? [] : branches(group, ply) }
  })
}
