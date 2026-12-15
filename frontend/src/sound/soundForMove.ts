import { Chess } from 'chess.js'
import type { SoundEvent } from './SoundPlayer'

/** Which sound a move makes, from the position before it: castle, capture or a plain move. */
export function soundForMove(fen: string, uci: string): Extract<SoundEvent, 'move' | 'capture' | 'castle'> {
  try {
    const move = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (move.isKingsideCastle() || move.isQueensideCastle()) return 'castle'
    if (move.isCapture() || move.isEnPassant()) return 'capture'
  } catch {
    // An illegal or unknown move still gets the plain move sound.
  }
  return 'move'
}
