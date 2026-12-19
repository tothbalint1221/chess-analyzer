from dataclasses import dataclass
from typing import Any

from chess_analyzer.domain import LineStats, summarize
from chess_analyzer.storage import LOCAL_PROFILE, ProfileStore, check_favorite_key


@dataclass(frozen=True)
class Profile:
    id: str
    name: str
    settings: dict[str, Any] | None
    favorites: list[str]


class ProfileService:
    """The local profile: settings, favorites and the statistics of its training runs."""

    def __init__(self, store: ProfileStore) -> None:
        self._store = store

    def profile(self) -> Profile:
        return Profile(LOCAL_PROFILE, "Local profile", self._store.settings(), self._store.favorites())

    def save_settings(self, settings: dict[str, Any]) -> dict[str, Any]:
        self._store.save_settings(settings)
        return settings

    def add_favorite(self, key: str) -> None:
        check_favorite_key(key)
        self._store.add_favorite(key)

    def remove_favorite(self, key: str) -> None:
        check_favorite_key(key)
        self._store.remove_favorite(key)

    def stats(self) -> list[LineStats]:
        return summarize(self._store.results())

    def close(self) -> None:
        self._store.close()
