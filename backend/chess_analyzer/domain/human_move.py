from dataclasses import dataclass


@dataclass(frozen=True)
class HumanMove:
    """How likely a person of a given rating is to play this move. It does not say whether the move is good."""

    uci: str
    san: str
    probability: float
    """From 0 to 1. The legal moves of a position add up to 1."""


@dataclass(frozen=True)
class HumanEstimate:
    fen: str
    moves: tuple[HumanMove, ...]
    """Every legal move, most likely first. Empty when the game is over in this position."""
