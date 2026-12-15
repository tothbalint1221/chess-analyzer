"""Domain objects of the opening trainer. They hold data and rules, no I/O."""

from chess_analyzer.domain.line import Line
from chess_analyzer.domain.line_stats import LineStats, summarize
from chess_analyzer.domain.move_result import MoveResult
from chess_analyzer.domain.opening import Opening, UnknownLineError
from chess_analyzer.domain.training_result import TrainingResult

__all__ = ["Line", "LineStats", "MoveResult", "Opening", "TrainingResult", "UnknownLineError", "summarize"]
