from abc import ABC, abstractmethod
from typing import Any

from chess_analyzer.domain import TrainingResult

LOCAL_PROFILE = "local"
FAVORITE_KINDS = ("opening:", "variation:", "line:")


def check_favorite_key(key: str) -> None:
    """Keys look like 'opening:french-defense', 'variation:french-defense:Advance Variation'
    or 'line:french-defense:702e3570cc'."""
    if not key.startswith(FAVORITE_KINDS) or len(key) > 300:
        raise ValueError("Favorite key must start with opening:, variation: or line:")


class ProfileStore(ABC):
    """Everything saved for one profile: settings, favorites and training results."""

    @abstractmethod
    def settings(self) -> dict[str, Any] | None:
        """None until the first save."""

    @abstractmethod
    def save_settings(self, settings: dict[str, Any]) -> None: ...

    @abstractmethod
    def favorites(self) -> list[str]: ...

    @abstractmethod
    def add_favorite(self, key: str) -> None:
        """Adding one that is already there changes nothing."""

    @abstractmethod
    def remove_favorite(self, key: str) -> None:
        """Removing one that is not there changes nothing."""

    @abstractmethod
    def add_result(self, result: TrainingResult) -> None: ...

    @abstractmethod
    def results(self) -> list[TrainingResult]: ...
