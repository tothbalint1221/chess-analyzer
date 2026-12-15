"""Free analysis: naming the opening of a position and evaluating it with an engine."""

from chess_analyzer.analysis.engine import AnalysisSupersededError, Engine, EngineUnavailableError, NoEngine
from chess_analyzer.analysis.recognizer import OpeningRecognizer

__all__ = ["AnalysisSupersededError", "Engine", "EngineUnavailableError", "NoEngine", "OpeningRecognizer"]
