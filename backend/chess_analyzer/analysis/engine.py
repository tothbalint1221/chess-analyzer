from abc import ABC, abstractmethod

from chess_analyzer.domain import Evaluation


class EngineUnavailableError(RuntimeError):
    """No chess engine was found on this machine."""


class AnalysisSupersededError(RuntimeError):
    """A newer analysis request stopped this one."""


class Engine(ABC):
    """Evaluates positions. The analysis page depends on this, not on Stockfish."""

    @property
    @abstractmethod
    def name(self) -> str | None:
        """None when there is no engine."""

    @abstractmethod
    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        """Blocks until done. A newer call stops an older one, which raises AnalysisSupersededError."""

    @abstractmethod
    def close(self) -> None:
        """Frees the engine process, if any."""


class NoEngine(Engine):
    """Used when Stockfish is not installed: the free board and recognition still work."""

    @property
    def name(self) -> str | None:
        return None

    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        raise EngineUnavailableError("No chess engine is installed")

    def close(self) -> None:
        pass
