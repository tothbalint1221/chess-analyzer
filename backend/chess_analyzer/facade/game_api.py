from typing import Any

from chess_analyzer.domain import LineStats, MoveResult, Opening
from chess_analyzer.services import OpeningService, Profile, ProfileService, TrainingService, TrainingStart


class GameApi:
    """The only thing the API layer calls. No logic here: every method hands off to a service."""

    def __init__(self, openings: OpeningService, training: TrainingService, profile: ProfileService) -> None:
        self._openings = openings
        self._training = training
        self._profile = profile

    def openings(self) -> list[Opening]:
        return self._openings.all()

    def opening(self, opening_id: str) -> Opening:
        return self._openings.get(opening_id)

    def start_training(self, opening_id: str, line_id: str, color: str, depth: int, start_ply: int = 0) -> TrainingStart:
        return self._training.start(opening_id, line_id, color, depth, start_ply)

    def play_move(self, session_id: str, move: str) -> MoveResult:
        return self._training.move(session_id, move)

    def hint(self, session_id: str) -> str | None:
        return self._training.hint(session_id)

    def profile(self) -> Profile:
        return self._profile.profile()

    def save_settings(self, settings: dict[str, Any]) -> dict[str, Any]:
        return self._profile.save_settings(settings)

    def add_favorite(self, key: str) -> None:
        self._profile.add_favorite(key)

    def remove_favorite(self, key: str) -> None:
        self._profile.remove_favorite(key)

    def stats(self) -> list[LineStats]:
        return self._profile.stats()
