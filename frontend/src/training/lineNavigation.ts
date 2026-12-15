import type { LineSummary, OpeningSummary } from '../api'

export interface LineRef {
  opening: OpeningSummary
  line: LineSummary
}

export interface NeighbourLines {
  previous?: LineRef
  next?: LineRef
}

/** The lines before and after the current one, in catalog order.
 *  At the last line of an opening, "next" is the first line of the next opening. No wrap-around. */
export function neighbourLines(openings: OpeningSummary[], openingId: string, lineId: string): NeighbourLines {
  const all: LineRef[] = openings.flatMap((opening) => opening.lines.map((line) => ({ opening, line })))
  const index = all.findIndex((ref) => ref.opening.id === openingId && ref.line.id === lineId)
  if (index === -1) return {}
  return { previous: all[index - 1], next: all[index + 1] }
}
