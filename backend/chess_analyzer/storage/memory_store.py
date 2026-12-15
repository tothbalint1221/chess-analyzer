from typing import Any

from chess_analyzer.domain import TrainingResult
from chess_analyzer.storage.profile_store import ProfileStore


class InMemoryProfileStore(ProfileStore):
    """Keeps nothing after a restart. For tests."""

    def __init__(self) -> None:
        self._settings: dict[str, Any] | None = None
        self._favorites: list[str] = []
        self._results: list[TrainingResult] = []

    def settings(self) -> dict[str, Any] | None:
        return self._settings

    def save_settings(self, settings: dict[str, Any]) -> None:
        self._settings = settings

    def favorites(self) -> list[str]:
        return list(self._favorites)

    def add_favorite(self, key: str) -> None:
        if key not in self._favorites:
            self._favorites.append(key)

    def remove_favorite(self, key: str) -> None:
        if key in self._favorites:
            self._favorites.remove(key)

    def add_result(self, result: TrainingResult) -> None:
        self._results.append(result)

    def results(self) -> list[TrainingResult]:
        return list(self._results)
