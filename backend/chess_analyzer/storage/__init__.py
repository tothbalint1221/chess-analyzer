"""Where the profile is saved. Code depends on ProfileStore, not on a concrete store."""

from chess_analyzer.storage.json_file_store import JsonFileProfileStore
from chess_analyzer.storage.memory_store import InMemoryProfileStore
from chess_analyzer.storage.profile_store import (
    LOCAL_PROFILE,
    ActiveRunError,
    CycleExistsError,
    FavoriteStore,
    GameStore,
    ProfileStore,
    PuzzleStore,
    RepertoireStore,
    ResultStore,
    ReviewStore,
    SettingsStore,
    WoodpeckerStore,
    check_favorite_key,
)

__all__ = [
    "ActiveRunError",
    "CycleExistsError",
    "FavoriteStore",
    "GameStore",
    "InMemoryProfileStore",
    "JsonFileProfileStore",
    "LOCAL_PROFILE",
    "ProfileStore",
    "PuzzleStore",
    "RepertoireStore",
    "ResultStore",
    "ReviewStore",
    "SettingsStore",
    "WoodpeckerStore",
    "check_favorite_key",
]
