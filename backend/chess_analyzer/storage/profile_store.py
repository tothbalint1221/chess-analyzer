from abc import ABC, abstractmethod
from dataclasses import fields
from datetime import timedelta
from typing import Any

from chess_analyzer.domain import Game, GameReview, Repertoire, ReviewedMove, Score, TrainingResult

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


class SettingsStore(ABC):
    @abstractmethod
    def settings(self) -> dict[str, Any] | None:
        """None until the first save."""

    @abstractmethod
    def save_settings(self, settings: dict[str, Any]) -> None: ...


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


class ProfileStore(SettingsStore, FavoriteStore, ResultStore, RepertoireStore, GameStore, ReviewStore):
    """Everything saved for one profile. Code that needs only one part asks for the smaller store."""

    def close(self) -> None:
        """Frees connections when the server stops. Nothing to free by default."""
