"""Domain objects of the opening trainer. They hold data and rules, no I/O."""

from chess_analyzer.domain.line import Line
from chess_analyzer.domain.move_result import MoveResult
from chess_analyzer.domain.opening import Opening, UnknownLineError

__all__ = ["Line", "MoveResult", "Opening", "UnknownLineError"]
