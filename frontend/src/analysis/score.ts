import type { EngineLine } from '../api'

/** '+0.32', '-1.50', '#3' (White mates) or '-#2' (Black mates). */
export function formatScore(line: Pick<EngineLine, 'score_cp' | 'mate'>): string {
  if (line.mate !== null) return (line.mate < 0 ? '-#' : '#') + Math.abs(line.mate)
  const pawns = (line.score_cp ?? 0) / 100
  return (pawns > 0 ? '+' : '') + pawns.toFixed(2)
}

/** White's share of the evaluation bar, 0–100. Mate fills it; ±4 pawns is about 90 / 10. */
export function whiteShare(line: Pick<EngineLine, 'score_cp' | 'mate'>): number {
  if (line.mate !== null) return line.mate > 0 ? 100 : line.mate < 0 ? 0 : 50
  return 100 / (1 + Math.exp(-(line.score_cp ?? 0) / 180))
}
