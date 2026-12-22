from abc import ABC, abstractmethod

from chess_analyzer.domain.woodpecker import Cycle


class SchedulePolicy(ABC):
    """How long each cycle may take and when the run is over. Another schedule is another subclass."""

    @abstractmethod
    def planned_days(self, previous: Cycle | None) -> int:
        """Days for the next cycle; previous is the closed cycle before it, None for the first one."""

    @abstractmethod
    def is_last(self, cycle: Cycle, complete: bool) -> bool:
        """Whether the run ends after this closed cycle. complete: every puzzle of the cycle was reached."""


class HalvingSchedule(SchedulePolicy):
    """The book's schedule: about four weeks first, then each cycle half the days the previous one really
    took (rounded up), until a whole cycle is done in one day or the seventh cycle is over."""

    def __init__(self, first_days: int = 28, max_cycles: int = 7) -> None:
        if first_days < 1 or max_cycles < 1:
            raise ValueError("first_days and max_cycles must be at least 1")
        self.first_days = first_days
        self.max_cycles = max_cycles

    def planned_days(self, previous: Cycle | None) -> int:
        if previous is None:
            return self.first_days
        return max(1, -(-previous.actual_days() // 2))

    def is_last(self, cycle: Cycle, complete: bool) -> bool:
        return cycle.number >= self.max_cycles or (complete and cycle.actual_days() == 1)
