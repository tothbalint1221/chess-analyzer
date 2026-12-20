from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Game:
    """One imported game. The id is the source and the source's own id, so importing it again is skipped."""

    id: str
    source: str
    """chesscom, lichess or pgn"""
    url: str | None
    white: str
    black: str
    white_elo: int | None
    black_elo: int | None
    result: str
    """1-0, 0-1, 1/2-1/2 or *"""
    played_at: datetime | None
    time_class: str | None
    user_color: str | None
    """white or black when the importing user played it, otherwise None"""
    opening: str | None
    start_fen: str
    moves: tuple[str, ...]
    """UCI moves from start_fen"""
    pgn: str
    imported_at: datetime
    clocks: tuple[float | None, ...] | None = None
    """Seconds left on the mover's clock after each ply, from the PGN's %clk comments; None when the
    PGN has none."""

    @property
    def plies(self) -> int:
        return len(self.moves)
