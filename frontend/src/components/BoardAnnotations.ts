export type Ink = 'green' | 'red' | 'blue' | 'yellow'
export interface Mark { from: number; to: number; ink: Ink }

// Squares are indexed from a8 to h1 regardless of the current board orientation.
export function orient(square: number, side: 'white' | 'black') {
  return side === 'white' ? square : 63 - square
}

export function geometry(mark: Mark, side: 'white' | 'black') {
  const a = orient(mark.from, side), b = orient(mark.to, side)
  const x = a % 8, y = Math.floor(a / 8)
  const dx = b % 8 - x, dy = Math.floor(b / 8) - y
  const knight = Math.abs(dx * dy) === 2
  const corner = knight
    ? { x: x + (Math.abs(dx) === 2 ? dx : 0), y: y + (Math.abs(dy) === 2 ? dy : 0) }
    : undefined
  return { x, y, dx, dy, corner }
}

export class BoardAnnotations {
  private marks: Mark[] = []

  preview(mark: Mark): Mark[] {
    const other = this.marks.filter(m => m.from !== mark.from || m.to !== mark.to)
    return [...other, mark]
  }

  toggle(mark: Mark) {
    const existing = this.marks.find(m => m.from === mark.from && m.to === mark.to)
    this.marks = existing?.ink === mark.ink ? this.marks.filter(m => m !== existing) : this.preview(mark)
    return this.marks
  }

  clear() { this.marks = [] }
  get current(): readonly Mark[] { return this.marks }
}
