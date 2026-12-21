from dataclasses import dataclass
from datetime import datetime

LICHESS = "lichess"
OWN = "own"


@dataclass(frozen=True)
class Puzzle:
    """A position with one right line, in the Lichess format: fen is the position before the
    opponent's move, moves[0] is that move (played for the player), and from there the player's
    moves and the replies alternate."""

    id: str
    fen: str
    moves: tuple[str, ...]
    rating: int
    themes: tuple[str, ...]
    source: str = LICHESS
    rating_deviation: int | None = None
    popularity: int | None = None
    plays: int | None = None


@dataclass(frozen=True)
class PuzzleRating:
    """The profile's puzzle rating, Glicko-2 as on Lichess."""

    rating: float = 1500.0
    deviation: float = 350.0
    volatility: float = 0.06


@dataclass(frozen=True)
class PuzzleAttempt:
    id: int
    puzzle_id: str
    solved: bool
    hinted: bool
    seconds: float
    rating_before: float
    rating_after: float
    at: datetime

    @property
    def delta(self) -> int:
        return round(self.rating_after) - round(self.rating_before)
