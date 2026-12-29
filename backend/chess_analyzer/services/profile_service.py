from dataclasses import dataclass
from typing import Any

from chess_analyzer.domain import LineStats, summarize
from chess_analyzer.storage import LOCAL_PROFILE, FavoriteStore, ResultStore, SettingsStore, check_favorite_key


@dataclass(frozen=True)
class Profile:
    id: str
    name: str
    settings: dict[str, Any] | None
    favorites: list[str]


class ProfileService:
    """The local profile: settings, favorites and the statistics of its training runs.
    It only reads and writes them; closing the storage is the GameApi's job."""

    def __init__(self, settings: SettingsStore, favorites: FavoriteStore, results: ResultStore) -> None:
        self._settings = settings
        self._favorites = favorites
        self._results = results

    def profile(self) -> Profile:
        return Profile(LOCAL_PROFILE, "Local profile", self._settings.settings(), self._favorites.favorites())

    def save_settings(self, settings: dict[str, Any]) -> dict[str, Any]:
        self._settings.save_settings(settings)
        return settings

    def update_settings(self, changes: dict[str, Any]) -> dict[str, Any]:
        """Changes only the given settings and returns all of them."""
        return self._settings.update_settings(changes)

    def add_favorite(self, key: str) -> None:
        check_favorite_key(key)
        self._favorites.add_favorite(key)

    def remove_favorite(self, key: str) -> None:
        check_favorite_key(key)
        self._favorites.remove_favorite(key)

    def stats(self) -> list[LineStats]:
        return summarize(self._results.results())
