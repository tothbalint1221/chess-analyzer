from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Repertoire:
    """A named set of the player's own lines. Each line is UCI moves from the start position."""

    id: str
    name: str
    lines: tuple[tuple[str, ...], ...]
    created_at: datetime
    updated_at: datetime
