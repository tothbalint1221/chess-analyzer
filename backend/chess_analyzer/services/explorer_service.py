import chess

from chess_analyzer.domain import MastersPosition
from chess_analyzer.explorer import MastersExplorer


class ExplorerService:
    """Checks the position and asks the masters explorer about it."""

    def __init__(self, explorer: MastersExplorer) -> None:
        self._explorer = explorer

    def masters(self, fen: str) -> MastersPosition:
        try:
            board = chess.Board(fen)
        except ValueError:
            raise ValueError("Invalid FEN") from None
        if not board.is_valid():
            raise ValueError("The FEN is not a legal position")
        if board.is_game_over():
            return MastersPosition((), 0, None)
        return self._explorer.position(board.fen())

    def close(self) -> None:
        self._explorer.close()
