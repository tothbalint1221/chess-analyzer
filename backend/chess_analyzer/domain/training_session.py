import chess

from chess_analyzer.domain.line import Line


class TrainingSession:
    """Track one opening line. Depth counts individual moves by either side."""

    def __init__(self, line: Line, color: str, depth: int) -> None:
        if color not in ("white", "black"):
            raise ValueError("Color must be white or black")
        if type(depth) is not int or not 1 <= depth <= 20:
            raise ValueError("Depth must be an integer from 1 to 20")

        self.line = line
        self._player = chess.WHITE if color == "white" else chess.BLACK
        self._limit = min(depth, line.move_count)
        self._board = chess.Board()

    @property
    def moves(self) -> tuple[str, ...]:
        return self.line.moves[:self._board.ply()]

    @property
    def fen(self) -> str:
        return self._board.fen()

    @property
    def done(self) -> bool:
        return self._board.ply() >= self._limit

    @property
    def bot_turn(self) -> bool:
        return not self.done and self._board.turn != self._player

    @property
    def expected_move(self) -> str | None:
        return None if self.done else self.line.moves[self._board.ply()]

    def play(self, move: str) -> None:
        if self.done:
            raise ValueError("Training session is complete")
        if move != self.expected_move:
            raise ValueError("Move does not match the opening line")
        self._board.push_uci(move)
