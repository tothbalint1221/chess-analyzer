"""Expected points from engine scores, and the accuracy of moves and games."""

import math

from chess_analyzer.domain.review import Score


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
