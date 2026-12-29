"""What the pieces are worth, and whether a move gives one up."""

import chess

PIECE_VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def is_sacrifice(board: chess.Board, move: chess.Move) -> bool:
    """The moved piece (not a pawn or the king) can be taken afterwards for less than it is worth,
    or for free. board is the position before the move."""
    piece = board.piece_at(move.from_square)
    if piece is None or piece.piece_type in (chess.PAWN, chess.KING):
        return False
    taken = board.piece_at(move.to_square)
    if taken is not None and PIECE_VALUES[taken.piece_type] >= PIECE_VALUES[piece.piece_type]:
        return False
    after = board.copy(stack=False)
    after.push(move)
    attackers = after.attackers(after.turn, move.to_square)
    if not attackers:
        return False
    cheapest = min(PIECE_VALUES[after.piece_type_at(square)] for square in attackers)
    defended = bool(after.attackers(not after.turn, move.to_square))
    return cheapest < PIECE_VALUES[piece.piece_type] or not defended
