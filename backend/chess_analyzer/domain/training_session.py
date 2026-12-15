import chess

from chess_analyzer.domain.line import Line


class TrainingSession:
    """Track one opening line. Depth counts individual moves by either side from the start position.
    start_ply moves of the line are played before training starts, to practise from a branch."""

    def __init__(self, line: Line, color: str, depth: int, start_ply: int = 0) -> None:
        if color not in ("white", "black"):
            raise ValueError("Color must be white or black")
        if type(depth) is not int or depth < 1:
            raise ValueError("Depth must be a positive integer")

        self.line = line
        self.color = color
        self._player = chess.WHITE if color == "white" else chess.BLACK
        self._limit = min(depth, line.move_count)
        if type(start_ply) is not int or not 0 <= start_ply < self._limit:
            raise ValueError(f"Start ply must be an integer from 0 to {self._limit - 1}")
        self.start_ply = start_ply
        self._board = chess.Board()
        for move in line.moves[:start_ply]:
            self._board.push_uci(move)

    @property
    def limit(self) -> int:
        """The ply the session ends at: the depth, or the end of a shorter line."""
        return self._limit

    @property
    def full(self) -> bool:
        """Covers the whole line from the first move."""
        return self.start_ply == 0 and self._limit == self.line.move_count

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
