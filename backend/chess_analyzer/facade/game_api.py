from chess_analyzer.domain import MoveResult, Opening
from chess_analyzer.services import OpeningService, TrainingService, TrainingStart


class GameApi:
    """The only thing the API layer calls. No logic here: every method hands off to a service."""

    def __init__(self, openings: OpeningService, training: TrainingService) -> None:
        self._openings = openings
        self._training = training

    def openings(self) -> list[Opening]:
        return self._openings.all()

    def start_training(self, opening_id: str, line_id: str, color: str, depth: int) -> TrainingStart:
        return self._training.start(opening_id, line_id, color, depth)

    def play_move(self, session_id: str, move: str) -> MoveResult:
        return self._training.move(session_id, move)

    def hint(self, session_id: str) -> str | None:
        return self._training.hint(session_id)
