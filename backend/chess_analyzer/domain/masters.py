from dataclasses import dataclass


@dataclass(frozen=True)
class MasterMove:
    """A move played from a position in master games, with how those games ended."""

    uci: str
    san: str
    games: int
    white: int
    draws: int
    black: int


@dataclass(frozen=True)
class MasterOpening:
    eco: str
    name: str


@dataclass(frozen=True)
class MastersPosition:
    """What masters played from one position."""

    moves: tuple[MasterMove, ...]
    """Most played first. Empty when no master game reached the position."""
    total: int
    """All master games that reached the position."""
    opening: MasterOpening | None
