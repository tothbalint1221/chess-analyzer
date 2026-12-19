from abc import ABC, abstractmethod

from chess_analyzer.domain import MastersPosition

NO_TOKEN = "no_token"
UNAVAILABLE = "unavailable"
RATE_LIMITED = "rate_limited"


class ExplorerUnavailableError(RuntimeError):
    """The master games cannot be read now. reason is NO_TOKEN, UNAVAILABLE or RATE_LIMITED;
    in every case the user can continue with Stockfish instead."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


class MastersExplorer(ABC):
    """Looks up the moves masters played from a position. Training depends on this, not on Lichess."""

    @abstractmethod
    def position(self, fen: str) -> MastersPosition:
        """Blocks until done. Raises ExplorerUnavailableError when there is no answer."""

    def close(self) -> None:
        """Frees connections when the server stops. Nothing to free by default."""


class NoMastersExplorer(MastersExplorer):
    """Used when there is no Lichess token: everything else still works."""

    def position(self, fen: str) -> MastersPosition:
        raise ExplorerUnavailableError(NO_TOKEN, "No Lichess token is set (LICHESS_TOKEN)")
