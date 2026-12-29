from abc import ABC, abstractmethod
from dataclasses import fields
from datetime import datetime, timedelta
from typing import Any

from chess_analyzer.domain import (
    Game,
    GameReview,
    Puzzle,
    PuzzleAttempt,
    PuzzleRating,
    Repertoire,
    ReviewedMove,
    Score,
    TrainingResult,
)
from chess_analyzer.domain.woodpecker import Cycle, CycleResult, WoodpeckerRun, WoodpeckerSet

LOCAL_PROFILE = "local"
MOVE_FIELDS = {field.name for field in fields(ReviewedMove)}


def move_from_json(item: dict[str, Any]) -> ReviewedMove:
    """A saved reviewed move. Keys it does not know are left out, so a review saved by a newer
    version still opens on an older one (two computers sharing one database)."""
    known = {key: value for key, value in item.items() if key in MOVE_FIELDS}
    return ReviewedMove(**{**known, "before": Score(**item["before"]), "after": Score(**item["after"])})
FAVORITE_KINDS = ("opening:", "variation:", "line:")


def check_favorite_key(key: str) -> None:
    """Keys look like 'opening:french-defense', 'variation:french-defense:Advance Variation'
    or 'line:french-defense:702e3570cc'."""
    if not key.startswith(FAVORITE_KINDS) or len(key) > 300:
        raise ValueError("Favorite key must start with opening:, variation: or line:")


def merge_settings(saved: dict[str, Any] | None, changes: dict[str, Any]) -> dict[str, Any]:
    """saved with only the changed keys replaced. Groups of settings (engine, shortcuts) merge key by key too."""
    merged = dict(saved or {})
    for key, value in changes.items():
        current = merged.get(key)
        merged[key] = merge_settings(current, value) if isinstance(current, dict) and isinstance(value, dict) else value
    return merged


class SettingsStore(ABC):
    @abstractmethod
    def settings(self) -> dict[str, Any] | None:
        """None until the first save."""

    @abstractmethod
    def save_settings(self, settings: dict[str, Any]) -> None:
        """Replaces them all."""

    @abstractmethod
    def update_settings(self, changes: dict[str, Any]) -> dict[str, Any]:
        """Merges the changes into the saved settings (merge_settings) and returns the result. Reading and
        writing are one step, so two browsers changing different settings both keep theirs."""


class FavoriteStore(ABC):
    @abstractmethod
    def favorites(self) -> list[str]: ...

    @abstractmethod
    def add_favorite(self, key: str) -> None:
        """Adding one that is already there changes nothing."""

    @abstractmethod
    def remove_favorite(self, key: str) -> None:
        """Removing one that is not there changes nothing."""


class ResultStore(ABC):
    @abstractmethod
    def add_result(self, result: TrainingResult) -> None: ...

    def add_results(self, results: list[TrainingResult]) -> None:
        """Adds them all or, where the store can, none: copying a profile relies on it."""
        for result in results:
            self.add_result(result)

    @abstractmethod
    def results(self) -> list[TrainingResult]: ...


class RepertoireStore(ABC):
    @abstractmethod
    def repertoires(self) -> list[Repertoire]:
        """In the order they were created."""

    @abstractmethod
    def save_repertoire(self, repertoire: Repertoire) -> None:
        """Adds it, or replaces the one with the same id."""

    @abstractmethod
    def delete_repertoire(self, repertoire_id: str) -> None:
        """Deleting one that is not there changes nothing."""


class GameStore(ABC):
    @abstractmethod
    def games(self, limit: int, offset: int) -> list[Game]:
        """Newest first: by played_at, or imported_at when the date is unknown."""

    @abstractmethod
    def game_count(self) -> int: ...

    @abstractmethod
    def game(self, game_id: str) -> Game | None: ...

    @abstractmethod
    def add_games(self, games: list[Game]) -> list[str]:
        """Saves the ones not saved yet and returns their ids. A game saved before without clocks
        gets them when the new copy has them; nothing else of a saved game changes."""


class ReviewStore(ABC):
    @abstractmethod
    def review(self, game_id: str) -> GameReview | None: ...

    @abstractmethod
    def save_review(self, review: GameReview) -> None:
        """Adds it, or replaces the review of the same game."""

    @abstractmethod
    def review_states(self, game_ids: list[str]) -> dict[str, tuple[str, int]]:
        """Status and number of plies done, for the given games that have a review."""

    @abstractmethod
    def pending_reviews(self) -> list[str]:
        """Games whose review is queued or was running when the server stopped."""

    # Two servers may share one database (two computers, one at a time, or one left asleep). Each
    # review in progress is held by one worker; the hold runs out if the worker stops renewing it.

    @abstractmethod
    def claim_review(self, worker: str, lease: timedelta) -> str | None:
        """Gives worker the newest pending review that nobody else holds, or whose hold is older than
        lease, and returns its game id. None when there is none."""

    @abstractmethod
    def take_review(self, review: GameReview, worker: str) -> None:
        """Saves a new review (new settings, or after a failure) and gives it to worker, whoever held it."""

    @abstractmethod
    def reclaim_review(self, game_id: str, worker: str) -> None:
        """Gives a queued or running review to worker, whoever held it, keeping what is saved: asking
        for the same review again takes it over. Does nothing once it is done."""

    @abstractmethod
    def save_claimed(self, review: GameReview, worker: str) -> bool:
        """Saves the review and renews the hold, only while worker still holds it. False when another
        worker has taken it over."""


class PuzzleStore(ABC):
    """The puzzle catalog, shared by every profile, and the profile's attempts and puzzle rating."""

    @abstractmethod
    def puzzle(self, puzzle_id: str) -> Puzzle | None: ...

    @abstractmethod
    def add_puzzles(self, puzzles: list[Puzzle]) -> int:
        """Adds the ones not in the catalog yet and returns how many. Never changes a saved puzzle."""

    @abstractmethod
    def puzzle_count(self) -> int: ...

    @abstractmethod
    def theme_counts(self) -> dict[str, int]:
        """How many puzzles of the catalog carry each theme."""

    @abstractmethod
    def find_puzzle(self, rating_min: int, rating_max: int, themes: list[str], failed: bool) -> Puzzle | None:
        """A random puzzle rated within the range that has any of the themes (all of them when the list
        is empty). failed=False: one the profile has never tried. failed=True: one whose latest attempt
        was not a clean solve (it went wrong, or needed a hint)."""

    @abstractmethod
    def puzzle_rating(self) -> PuzzleRating | None:
        """None before the first rated attempt."""

    @abstractmethod
    def attempted(self, puzzle_id: str) -> bool: ...

    @abstractmethod
    def add_attempt(self, puzzle_id: str, solved: bool, hinted: bool, seconds: float,
                    before: PuzzleRating, after: PuzzleRating) -> PuzzleAttempt:
        """Saves the attempt and, in the same step, after as the profile's puzzle rating."""

    @abstractmethod
    def attempts(self, limit: int, before: int | None) -> list[PuzzleAttempt]:
        """Newest first; before is an attempt id, for the next page."""

    @abstractmethod
    def theme_scores(self) -> dict[str, tuple[int, int]]:
        """Per theme: attempts and solved attempts of the profile."""


class ActiveRunError(Exception):
    """The profile already has an unfinished Woodpecker run."""


class CycleExistsError(Exception):
    """That cycle of the run is saved already (two starts at once)."""


class WoodpeckerStore(ABC):
    """Woodpecker sets, shared by every profile, and the profile's runs, cycles and results.
    Times come from the caller, so a store never reads the clock."""

    @abstractmethod
    def save_woodpecker_set(self, woodpecker_set: WoodpeckerSet) -> bool:
        """Saves a new set version with its entries; the puzzles must be in the catalog already.
        False when that id and version exist: a saved version never changes."""

    @abstractmethod
    def woodpecker_sets(self) -> list[WoodpeckerSet]:
        """Every saved version, oldest first."""

    @abstractmethod
    def woodpecker_set(self, set_id: str, version: int) -> WoodpeckerSet | None: ...

    @abstractmethod
    def start_run(self, set_id: str, version: int, at: datetime, planned_days: int) -> WoodpeckerRun:
        """Saves a run and its first cycle in one step. ActiveRunError when an unfinished run exists."""

    @abstractmethod
    def latest_run(self) -> WoodpeckerRun | None: ...

    @abstractmethod
    def woodpecker_run(self, run_id: int) -> WoodpeckerRun | None: ...

    @abstractmethod
    def cycles(self, run_id: int) -> list[Cycle]:
        """Oldest first."""

    @abstractmethod
    def add_cycle(self, run_id: int, number: int, planned_days: int, at: datetime) -> Cycle:
        """CycleExistsError when that cycle is saved already."""

    @abstractmethod
    def close_cycle(self, run_id: int, number: int, at: datetime, end_reason: str | None) -> None:
        """Closes the cycle; with an end_reason also finishes the run, in the same step."""

    @abstractmethod
    def cycle_results(self, run_id: int, cycle: int | None = None) -> list[CycleResult]:
        """In the order they came; one cycle's, or the whole run's."""

    @abstractmethod
    def add_cycle_result(self, result: CycleResult) -> bool:
        """False, and nothing saved, when that run, cycle and puzzle has a result already."""


class ProfileStore(SettingsStore, FavoriteStore, ResultStore, RepertoireStore, GameStore, ReviewStore, PuzzleStore,
                   WoodpeckerStore):
    """Everything saved for one profile. Code that needs only one part asks for the smaller store."""

    def close(self) -> None:
        """Frees connections when the server stops. Nothing to free by default."""
