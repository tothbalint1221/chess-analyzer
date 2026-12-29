"""Move labels and accuracy from engine scores. Rules in the spirit of chess.com and Lichess,
documented here; they do not promise the same labels as those sites."""

import math

import chess

from chess_analyzer.domain.review import Score

CHESSCOM = "chesscom"
LICHESS = "lichess"
RULES = (CHESSCOM, LICHESS)

# Expected points lost by the mover (0 = nothing, 1 = a won game thrown into a lost one).
CHESSCOM_LIMITS = (("excellent", 0.02), ("good", 0.05), ("inaccuracy", 0.10), ("mistake", 0.20))
"""Above the last limit: blunder."""
LICHESS_LIMITS = (("inaccuracy", 0.05), ("mistake", 0.10), ("blunder", 0.15))
"""Lichess's 0.1, 0.2 and 0.3 winning-chance drops, on the 0..1 scale used here."""
GREAT_GAP = 0.15
"""A best move that is not a capture is great when the engine's second choice would lose this much more."""
MISS_FROM = 0.65
"""After an opponent error, letting a position this good slip by 0.10 or more is a miss."""
PIECE_VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
ERRORS = ("inaccuracy", "mistake", "miss", "blunder")


def white_expectation(score: Score, white_to_move: bool) -> float:
    """White's expected points (0..1) from a score, with Lichess's winning-chance curve."""
    if score.mate is not None:
        if score.mate == 0:
            return 0.0 if white_to_move else 1.0
        return 1.0 if score.mate > 0 else 0.0
    cp = max(-1000, min(1000, score.cp or 0))
    return 1 / (1 + math.exp(-0.00368208 * cp))


def mover_expectations(before: Score, after: Score, white_moved: bool) -> tuple[float, float]:
    """The mover's expected points before (with best play) and after the move."""
    first = white_expectation(before, white_moved)
    second = white_expectation(after, not white_moved)
    return (first, second) if white_moved else (1 - first, 1 - second)


def move_accuracy(before: float, after: float) -> float:
    """Lichess's move accuracy formula on win percentages, 0..100."""
    drop = max(0.0, (before - after) * 100)
    return max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * drop) - 3.1669))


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


def label(
    rules: str,
    board: chess.Board,
    move: chess.Move,
    before: Score,
    after: Score,
    best: str | None,
    second: Score | None,
    book: bool,
    opponent_erred: bool,
) -> str:
    """board is the position before the move. second is the engine's second line there, if any."""
    if book:
        return "book"
    white_moved = board.turn == chess.WHITE
    could, got = mover_expectations(before, after, white_moved)
    loss = max(0.0, could - got)
    is_best = move.uci() == best

    if rules == LICHESS:
        for name, limit in reversed(LICHESS_LIMITS):
            if loss >= limit:
                return name
        return "best" if is_best else "good"

    if is_best or loss < 0.005:
        # No loss limit for the engine's first choice: before is already this move's score, so a drop
        # to after only shows that two separate searches differ a little.
        if got >= 0.5 and could < 0.95 and is_sacrifice(board, move):
            return "brilliant"
        # Captures are left out: taking back or grabbing material is rarely the hard-to-find move.
        if is_best and second is not None and not board.is_capture(move) and board.legal_moves.count() > 1:
            _, second_got = mover_expectations(before, second, white_moved)
            if could - second_got >= GREAT_GAP and 0.3 <= got <= 0.97:
                return "great"
        return "best"
    if opponent_erred and could >= MISS_FROM and loss >= 0.10 and got >= 0.35:
        return "miss"
    for name, limit in CHESSCOM_LIMITS:
        if loss <= limit:
            return name
    return "blunder"


def game_accuracy(moves: list[tuple[bool, float, float]]) -> tuple[float, float] | None:
    """White's and Black's mean move accuracy. moves: (white moved, mover before, mover after)."""
    sides = {True: [], False: []}
    for white_moved, before, after in moves:
        sides[white_moved].append(move_accuracy(before, after))
    if not sides[True] and not sides[False]:
        return None
    return mean(sides[True]), mean(sides[False])


def mean(values: list[float]) -> float:
    return round(sum(values) / len(values), 1) if values else 100.0
