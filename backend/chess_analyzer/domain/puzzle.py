from dataclasses import dataclass
from datetime import datetime

LICHESS = "lichess"
OWN = "own"
POLGAR = "polgar"
FAMOUS = "famous"
CATALOG_SOURCES = (LICHESS, OWN)
"""Sources the Custom puzzles catalog picks from. Puzzles of other sources are only in Woodpecker sets."""


@dataclass(frozen=True)
class Puzzle:
    """A position with one right line. With opponent_first (the Lichess format) fen is the position
    before the opponent's move and moves[0] is that move, played for the player; without it the player
    moves first from fen. From the player's first move on, the player's moves and the replies alternate."""

    id: str
    fen: str
    moves: tuple[str, ...]
    rating: int
    themes: tuple[str, ...]
    source: str = LICHESS
    rating_deviation: int | None = None
    popularity: int | None = None
    plays: int | None = None
    opponent_first: bool = True
    history: tuple[str, ...] = ()
    """UCI moves from the standard starting position to fen, when supplied by the source."""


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
