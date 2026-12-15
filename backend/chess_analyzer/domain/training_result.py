from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class TrainingResult:
    """One finished training run, saved once when the line is done."""

    opening_id: str
    line_id: str
    color: str
    start_ply: int
    depth: int
    full: bool
    """True when the run covered the whole line from the first move."""
    mistakes: int
    hints: int
    finished_at: datetime

    @property
    def clean(self) -> bool:
        return self.mistakes == 0 and self.hints == 0
