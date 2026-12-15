from abc import ABC, abstractmethod
from collections.abc import Sequence

from chess_analyzer.domain import Line


class MoveProvider(ABC):
    @abstractmethod
    def next_move(self, line: Line, moves_so_far: Sequence[str]) -> str | None:
        """Return the next UCI move, or None when the line is complete."""


class BookBot(MoveProvider):
    def next_move(self, line: Line, moves_so_far: Sequence[str]) -> str | None:
        index = len(moves_so_far)
        if tuple(moves_so_far) != line.moves[:index]:
            raise ValueError(f"Move history diverges from line '{line.id}'")
        if index == line.move_count:
            return None
        return line.moves[index]
