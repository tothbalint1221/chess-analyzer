from abc import ABC, abstractmethod
from collections.abc import Sequence

import chess


class HumanModelUnavailableError(RuntimeError):
    """The model that predicts human moves is not installed or could not be loaded."""

    reason = "no_maia"


class HumanMoveModel(ABC):
    """Predicts what people play. Separate from Engine, which says what is good."""

    @abstractmethod
    def predict(self, start: chess.Board, moves: Sequence[chess.Move], mover_elo: int,
                opponent_elo: int) -> dict[chess.Move, float]:
        """The probability of every legal move after `moves`, played from `start`. The moves are legal, and
        the game is not over. The way to a position matters, so the whole line is given. Ratings are on the
        scale of Lichess blitz; `mover_elo` is the side to move."""


class NoHumanModel(HumanMoveModel):
    """Used when Maia is not installed: everything else, Stockfish included, still works."""

    def predict(self, start: chess.Board, moves: Sequence[chess.Move], mover_elo: int,
                opponent_elo: int) -> dict[chess.Move, float]:
        raise HumanModelUnavailableError("The human move model is not installed")
