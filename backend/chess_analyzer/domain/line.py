from dataclasses import dataclass

from chess_analyzer.domain.uci import is_uci_move


@dataclass(frozen=True)
class Line:
    """One named line of an opening, as a list of UCI moves from the start position."""

    id: str
    name: str
    moves: tuple[str, ...]
    variation: str = ""
    """The variation the line belongs to, e.g. "Advance Variation"."""
    pgn: str = ""
    """The moves as the source wrote them, e.g. "1. e4 e6 2. d4 d5"."""

    def __post_init__(self) -> None:
        if not self.id:
            raise ValueError("Line id must not be empty")
        if not self.moves:
            raise ValueError(f"Line '{self.id}' has no moves")
        object.__setattr__(self, "moves", tuple(self.moves))
        for move in self.moves:
            if not is_uci_move(move):
                raise ValueError(f"Line '{self.id}' has a move that is not UCI: '{move}'")

    @property
    def move_count(self) -> int:
        return len(self.moves)
