from abc import ABC, abstractmethod
from typing import Any

from chess_analyzer.domain import Game, GameReview, Repertoire, TrainingResult

LOCAL_PROFILE = "local"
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


class ProfileStore(SettingsStore, FavoriteStore, ResultStore, RepertoireStore, GameStore, ReviewStore):
    """Everything saved for one profile. Code that needs only one part asks for the smaller store."""

    def close(self) -> None:
        """Frees connections when the server stops. Nothing to free by default."""
