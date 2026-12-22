from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime, timezone

from chess_analyzer.domain import Puzzle
from chess_analyzer.domain.woodpecker import (
    COMPLETED,
    DAY,
    EMPTY_CYCLE,
    Cycle,
    CycleResult,
    WoodpeckerRun,
    WoodpeckerSet,
)
from chess_analyzer.storage import ActiveRunError, CycleExistsError, PuzzleStore, WoodpeckerStore
from chess_analyzer.woodpecker.schedule import SchedulePolicy

NONE = "none"
SOLVING = "solving"
RESTING = "resting"
FINISHED = "finished"


class UnknownWoodpeckerError(KeyError):
    """No such set, run or puzzle in the cycle."""


class WoodpeckerConflictError(Exception):
    """The request does not fit the run's state: a run is already going, the cycle is closed, ..."""


@dataclass(frozen=True)
class CycleProgress:
    cycle: Cycle
    total: int
    done: int
    solved: int
    """Reached and solved without a hint."""
    seconds: float
    last_at: datetime | None = None


@dataclass(frozen=True)
class WoodpeckerState:
    status: str
    run: WoodpeckerRun | None = None
    progress: CycleProgress | None = None
    daily_target: int | None = None
    next_puzzle: Puzzle | None = None


@dataclass(frozen=True)
class CycleStats:
    progress: CycleProgress
    actual_days: int | None

    @property
    def accuracy(self) -> float | None:
        return self.progress.solved / self.progress.done if self.progress.done else None

    @property
    def avg_seconds(self) -> float | None:
        return self.progress.seconds / self.progress.done if self.progress.done else None


class WoodpeckerService:
    """Runs the Woodpecker Method on a fixed set.

    A cycle closes when every puzzle in it has a result, or when its deadline passes; the next cycle holds
    the puzzles reached in it (wrong ones too), in the set's order. A cycle closed with no result ends the
    run, and so does the schedule's last cycle. The next cycle starts when the profile asks, after a rest.
    Results are separate from the puzzle rating: repeating a puzzle here never moves it."""

    def __init__(self, store: WoodpeckerStore, puzzles: PuzzleStore, schedule: SchedulePolicy,
                 clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc)) -> None:
        self._store = store
        self._puzzles = puzzles
        self._schedule = schedule
        self._clock = clock
        self._sets: dict[tuple[str, int], WoodpeckerSet] = {}

    def sets(self) -> list[WoodpeckerSet]:
        latest: dict[str, WoodpeckerSet] = {}
        for woodpecker_set in self._store.woodpecker_sets():
            if woodpecker_set.id not in latest or woodpecker_set.version > latest[woodpecker_set.id].version:
                latest[woodpecker_set.id] = woodpecker_set
        return list(latest.values())

    def start(self, set_id: str) -> WoodpeckerState:
        woodpecker_set = next((item for item in self.sets() if item.id == set_id), None)
        if woodpecker_set is None:
            raise UnknownWoodpeckerError(f"No Woodpecker set {set_id!r}")
        current = self.current()
        if current.status in (SOLVING, RESTING):
            raise WoodpeckerConflictError("A Woodpecker run is already going")
        try:
            self._store.start_run(woodpecker_set.id, woodpecker_set.version, self._clock(),
                                  self._schedule.planned_days(None))
        except ActiveRunError as error:
            raise WoodpeckerConflictError(str(error)) from error
        return self.current()

    def current(self) -> WoodpeckerState:
        run = self._store.latest_run()
        if run is None:
            return WoodpeckerState(NONE)
        run, progress, remaining = self._snapshot(run)
        cycle = progress.cycle
        if run.finished:
            return WoodpeckerState(FINISHED, run, progress)
        if cycle.closed:
            return WoodpeckerState(RESTING, run, progress)
        days_left = max(1, -(-(cycle.deadline - self._clock()) // DAY))
        next_puzzle = self._puzzles.puzzle(remaining[0]) if remaining else None
        return WoodpeckerState(SOLVING, run, progress, -(-len(remaining) // days_left), next_puzzle)

    def record(self, run_id: int, cycle_number: int, puzzle_id: str, solved: bool, hinted: bool,
               seconds: float) -> tuple[bool, WoodpeckerState]:
        """Saves the result of the cycle's next puzzle (the set's order is fixed). True first when the same
        result was sent before: nothing is saved twice."""
        if seconds < 0:
            raise ValueError("seconds cannot be negative")
        state = self.current()
        same_cycle = (state.run is not None and state.run.id == run_id and state.progress is not None
                      and state.progress.cycle.number == cycle_number)
        if same_cycle and any(result.puzzle_id == puzzle_id
                              for result in self._store.cycle_results(run_id, cycle_number)):
            return True, state
        if state.status != SOLVING or not same_cycle:
            raise WoodpeckerConflictError("That run or cycle is not the one being solved")
        if state.next_puzzle is None or state.next_puzzle.id != puzzle_id:
            raise WoodpeckerConflictError(f"Puzzle {puzzle_id!r} is not the cycle's next puzzle")
        added = self._store.add_cycle_result(
            CycleResult(run_id, cycle_number, puzzle_id, solved, hinted, seconds, self._clock()))
        return not added, self.current()

    def next_cycle(self) -> WoodpeckerState:
        state = self.current()
        if state.status != RESTING or state.run is None or state.progress is None:
            raise WoodpeckerConflictError("The next cycle starts only after a closed cycle, while the run goes on")
        previous = state.progress.cycle
        try:
            self._store.add_cycle(state.run.id, previous.number + 1, self._schedule.planned_days(previous),
                                  self._clock())
        except CycleExistsError as error:  # started twice at once: the other request won
            raise WoodpeckerConflictError(str(error)) from error
        return self.current()

    def stats(self, run_id: int) -> list[CycleStats]:
        run = self._store.woodpecker_run(run_id)
        if run is None:
            raise UnknownWoodpeckerError(f"No Woodpecker run {run_id}")
        run, _, _ = self._snapshot(run)
        stats = []
        for cycle in self._store.cycles(run.id):
            progress, _ = self._progress(run, cycle)
            stats.append(CycleStats(progress, cycle.actual_days() if cycle.closed else None))
        return stats

    def _set(self, run: WoodpeckerRun) -> WoodpeckerSet:
        """A saved set version never changes, so it is read once."""
        key = (run.set_id, run.set_version)
        if key not in self._sets:
            woodpecker_set = self._store.woodpecker_set(*key)
            if woodpecker_set is None:
                raise UnknownWoodpeckerError(f"No Woodpecker set {run.set_id!r} version {run.set_version}")
            self._sets[key] = woodpecker_set
        return self._sets[key]

    def _progress(self, run: WoodpeckerRun, cycle: Cycle) -> tuple[CycleProgress, list[str]]:
        """The cycle's numbers and its puzzles not reached yet, in order. Its list is the whole set in the
        first cycle, later the puzzles reached in the cycle before, in the set's order."""
        order = [entry.puzzle_id for entry in self._set(run).entries]
        if cycle.number > 1:
            reached = {result.puzzle_id for result in self._store.cycle_results(run.id, cycle.number - 1)}
            order = [puzzle_id for puzzle_id in order if puzzle_id in reached]
        results = self._store.cycle_results(run.id, cycle.number)
        done = {result.puzzle_id for result in results}
        progress = CycleProgress(cycle, len(order), len(results),
                                 sum(result.solved and not result.hinted for result in results),
                                 sum(result.seconds for result in results),
                                 max((result.at for result in results), default=None))
        return progress, [puzzle_id for puzzle_id in order if puzzle_id not in done]

    def _snapshot(self, run: WoodpeckerRun) -> tuple[WoodpeckerRun, CycleProgress, list[str]]:
        """The run and its latest cycle. Closes that cycle first when it is done or past its deadline, and
        ends the run when that was the last cycle (or nothing was reached)."""
        cycle = self._store.cycles(run.id)[-1]
        progress, remaining = self._progress(run, cycle)
        now = self._clock()
        if run.finished or cycle.closed or (remaining and now < cycle.deadline):
            return run, progress, remaining
        # all reached: it closed with the last result (at once for an empty set); otherwise at the deadline
        closed_at = cycle.deadline if remaining else progress.last_at or now
        cycle = replace(cycle, finished_at=closed_at)
        if progress.done == 0:
            reason: str | None = EMPTY_CYCLE
        elif self._schedule.is_last(cycle, complete=not remaining):
            reason = COMPLETED
        else:
            reason = None
        self._store.close_cycle(run.id, cycle.number, closed_at, reason)
        if reason:
            run = replace(run, finished_at=closed_at, end_reason=reason)
        return run, replace(progress, cycle=cycle), remaining
