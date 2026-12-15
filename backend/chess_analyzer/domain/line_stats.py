from dataclasses import dataclass
from datetime import datetime

from chess_analyzer.domain.training_result import TrainingResult

CHECK_STREAK = 5
"""Clean runs in a row that earn the green check for a line and color."""


@dataclass(frozen=True)
class LineStats:
    opening_id: str
    line_id: str
    color: str
    attempts: int
    clean: int
    streak: int
    best_streak: int
    practice: int
    """How many of the attempts were partial (from a branch or not to the end)."""
    last_played: datetime

    @property
    def checked(self) -> bool:
        """Once earned, the check stays even after later mistakes."""
        return self.best_streak >= CHECK_STREAK


def summarize(results: list[TrainingResult]) -> list[LineStats]:
    """Totals per line and color, most recently played first."""
    groups: dict[tuple[str, str, str], list[TrainingResult]] = {}
    for result in sorted(results, key=lambda result: result.finished_at):
        groups.setdefault((result.opening_id, result.line_id, result.color), []).append(result)

    stats = []
    for (opening_id, line_id, color), runs in groups.items():
        streak = best = 0
        for run in runs:
            streak = streak + 1 if run.clean else 0
            best = max(best, streak)
        stats.append(LineStats(
            opening_id, line_id, color,
            attempts=len(runs),
            clean=sum(run.clean for run in runs),
            streak=streak,
            best_streak=best,
            practice=sum(not run.full for run in runs),
            last_played=runs[-1].finished_at,
        ))
    return sorted(stats, key=lambda item: item.last_played, reverse=True)
