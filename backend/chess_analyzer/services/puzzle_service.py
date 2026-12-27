from dataclasses import dataclass

from chess_analyzer.domain import Puzzle, PuzzleAttempt, PuzzleRating
from chess_analyzer.domain.puzzle import CATALOG_SOURCES
from chess_analyzer.puzzles.glicko import rate
from chess_analyzer.puzzles.lichess_puzzles import LichessPuzzles
from chess_analyzer.storage import PuzzleStore

ALL = "all"
FAILED = "failed"
MINE = "mine"
MIN_RATING = 0
MAX_RATING = 4000
MAX_PAGE = 100


class UnknownPuzzleError(KeyError):
    """No such puzzle, or none left for a filter."""


@dataclass(frozen=True)
class ThemeScore:
    key: str
    count: int
    attempts: int
    solved: int


class PuzzleService:
    """Picks puzzles from the catalog and keeps the profile's puzzle rating.

    Only the first attempt at a puzzle, without a hint, moves the rating, as on Lichess; a hint neither
    takes points nor gives them. A puzzle counts as failed while its latest attempt was not a clean
    solve (wrong, or with a hint), so it can be practised again: solving it cleanly takes it off."""

    def __init__(self, store: PuzzleStore, lichess: LichessPuzzles | None = None) -> None:
        self._store = store
        self._lichess = lichess
        self._theme_counts: dict[str, int] | None = None

    def close(self) -> None:
        if self._lichess is not None:
            self._lichess.close()

    def rating(self) -> PuzzleRating:
        return self._store.puzzle_rating() or PuzzleRating()

    def themes(self) -> list[ThemeScore]:
        if self._theme_counts is None:
            self._theme_counts = self._store.theme_counts()
        scores = self._store.theme_scores()
        return [ThemeScore(key, count, *scores.get(key, (0, 0)))
                for key, count in sorted(self._theme_counts.items(), key=lambda item: (-item[1], item[0]))]

    def next(self, include: str, rating_min: int, rating_max: int, themes: list[str]) -> Puzzle:
        if include not in (ALL, FAILED, MINE):
            raise ValueError("include must be all, failed or mine")
        if not MIN_RATING <= rating_min <= rating_max <= MAX_RATING:
            raise ValueError(f"The rating range must be within {MIN_RATING}..{MAX_RATING}, lowest first")
        if include == MINE:  # puzzles from the profile's own games come in a later round
            raise UnknownPuzzleError("no puzzle")
        puzzle = self._store.find_puzzle(rating_min, rating_max, themes, include == FAILED)
        if puzzle is None and include == ALL and self._lichess is not None:
            if self._store.add_puzzles(self._lichess.batch(rating_min, rating_max, themes)):
                self._theme_counts = None
                puzzle = self._store.find_puzzle(rating_min, rating_max, themes, False)
        if puzzle is None:
            raise UnknownPuzzleError("no puzzle")
        return puzzle

    def puzzle(self, puzzle_id: str) -> Puzzle:
        puzzle = self._store.puzzle(puzzle_id)
        if puzzle is None:
            raise UnknownPuzzleError(f"No puzzle {puzzle_id!r}")
        return puzzle

    def attempt(self, puzzle_id: str, solved: bool, seconds: float, hinted: bool) -> PuzzleAttempt:
        puzzle = self.puzzle(puzzle_id)
        if puzzle.source not in CATALOG_SOURCES:
            raise ValueError("A Woodpecker-only puzzle has no rating: save its result through Woodpecker")
        if seconds < 0:
            raise ValueError("seconds cannot be negative")
        before = self.rating()
        rated = not hinted and not self._store.attempted(puzzle_id)
        after = rate(before, puzzle.rating, puzzle.rating_deviation, solved) if rated else before
        return self._store.add_attempt(puzzle_id, solved, hinted, seconds, before, after)

    def attempts(self, limit: int, before: int | None) -> list[PuzzleAttempt]:
        return self._store.attempts(max(1, min(limit, MAX_PAGE)), before)
