"""Where the profile is saved. Code depends on ProfileStore, not on a concrete store."""

from chess_analyzer.storage.json_file_store import JsonFileProfileStore
from chess_analyzer.storage.memory_store import InMemoryProfileStore
from chess_analyzer.storage.profile_store import (
    LOCAL_PROFILE,
    FavoriteStore,
    ProfileStore,
    RepertoireStore,
    ResultStore,
    SettingsStore,
    check_favorite_key,
)

__all__ = [
    "FavoriteStore",
    "InMemoryProfileStore",
    "JsonFileProfileStore",
    "LOCAL_PROFILE",
    "ProfileStore",
    "RepertoireStore",
    "ResultStore",
    "SettingsStore",
    "check_favorite_key",
]
