from dataclasses import dataclass
from datetime import datetime

QUEUED = "queued"
RUNNING = "running"
DONE = "done"
FAILED = "failed"


@dataclass(frozen=True)
class Score:
    """From White's point of view, like the analysis page: cp in centipawns or mate in moves
    (negative: Black mates). mate 0 means the side to move is checkmated."""

    cp: int | None
    mate: int | None


@dataclass(frozen=True)
class ReviewedMove:
    ply: int
    """1 for White's first move"""
    uci: str
    san: str
    before: Score
    after: Score
    best: str | None
    """The engine's move in the position before; None when it had none."""
    label: str


@dataclass(frozen=True)
class GameReview:
    """The engine review of one game. While it runs, moves holds the plies done so far."""

    game_id: str
    status: str
    depth: int
    rules: str
    """chesscom or lichess"""
    moves: tuple[ReviewedMove, ...]
    accuracy: tuple[float, float] | None
    """White's and Black's, when done."""
    updated_at: datetime
