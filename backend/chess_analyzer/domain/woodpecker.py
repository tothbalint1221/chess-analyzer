"""The Woodpecker Method (Smith & Tikkanen): one fixed, ordered set of puzzles, solved again and again in
cycles that get shorter. Only the puzzles reached in a cycle go on to the next one, in the set's order."""

from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta

EASY = "easy"
MEDIUM = "medium"
HARD = "hard"
LEVELS = (EASY, MEDIUM, HARD)

EMPTY_CYCLE = "empty_cycle"
"""A cycle closed without a single puzzle reached: nothing is left to repeat."""
COMPLETED = "completed"
"""The last cycle is done (the policy's limit, or a whole cycle in one day)."""

DAY = timedelta(days=1)


@dataclass(frozen=True)
class SetEntry:
    position: int
    puzzle_id: str
    level: str


@dataclass(frozen=True)
class WoodpeckerSet:
    """A fixed version of a set. A changed set is a new version, so a run in progress never changes."""

    id: str
    version: int
    title: str
    entries: tuple[SetEntry, ...]

    @property
    def size(self) -> int:
        return len(self.entries)

    def levels(self) -> dict[str, int]:
        counts = Counter(entry.level for entry in self.entries)
        return {level: counts[level] for level in LEVELS}


@dataclass(frozen=True)
class WoodpeckerRun:
    """One pass through the method, up to the policy's last cycle."""

    id: int
    set_id: str
    set_version: int
    started_at: datetime
    finished_at: datetime | None = None
    end_reason: str | None = None

    @property
    def finished(self) -> bool:
        return self.finished_at is not None


@dataclass(frozen=True)
class Cycle:
    run_id: int
    number: int
    planned_days: int
    started_at: datetime
    finished_at: datetime | None = None

    @property
    def deadline(self) -> datetime:
        return self.started_at + self.planned_days * DAY

    @property
    def closed(self) -> bool:
        return self.finished_at is not None

    def actual_days(self) -> int:
        """Whole days the cycle took, at least one. Only for a closed cycle."""
        assert self.finished_at is not None
        return max(1, -(-(self.finished_at - self.started_at) // DAY))


@dataclass(frozen=True)
class CycleResult:
    run_id: int
    cycle: int
    puzzle_id: str
    solved: bool
    hinted: bool
    seconds: float
    at: datetime
