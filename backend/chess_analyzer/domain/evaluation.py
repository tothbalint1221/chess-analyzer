from dataclasses import dataclass


@dataclass(frozen=True)
class EngineLine:
    """One suggested continuation. Scores are from White's point of view:
    score_cp in centipawns, or mate in moves (negative: Black mates). One of them is None."""

    score_cp: int | None
    mate: int | None
    moves: tuple[str, ...]


@dataclass(frozen=True)
class Evaluation:
    fen: str
    depth: int
    lines: tuple[EngineLine, ...]
    """Best first. Empty when the game is over in this position."""


@dataclass(frozen=True)
class RecognizedOpening:
    """The deepest named position reached by a move sequence."""

    opening_id: str
    opening_name: str
    line_id: str
    line_name: str
    ply: int
