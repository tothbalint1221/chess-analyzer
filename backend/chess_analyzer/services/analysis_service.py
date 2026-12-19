import chess

from chess_analyzer.analysis import AnalysisTree, Engine, OpeningRecognizer, parse_analysis
from chess_analyzer.domain import Evaluation, RecognizedOpening

MAX_LINES = 5
MAX_DEPTH = 30


class AnalysisService:
    """Checks analysis requests and hands them to the recognizer and the engine."""

    def __init__(self, recognizer: OpeningRecognizer, engine: Engine) -> None:
        self._recognizer = recognizer
        self._engine = engine

    def opening(self, moves: list[str]) -> RecognizedOpening | None:
        return self._recognizer.recognize(moves)

    def engine_name(self) -> str | None:
        return self._engine.name

    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        if not 1 <= lines <= MAX_LINES:
            raise ValueError(f"Lines must be from 1 to {MAX_LINES}")
        if not 1 <= depth <= MAX_DEPTH:
            raise ValueError(f"Depth must be from 1 to {MAX_DEPTH}")
        try:
            board = chess.Board(fen)
        except ValueError:
            raise ValueError("Invalid FEN") from None
        if not board.is_valid():
            raise ValueError("The FEN is not a legal position")
        if board.is_game_over():
            return Evaluation(board.fen(), 0, ())
        return self._engine.evaluate(board.fen(), lines, depth)

    def load(self, text: str) -> AnalysisTree:
        """A PGN with its side lines and comments, or a FEN. InvalidPgnError says what is wrong."""
        return parse_analysis(text)

    def close(self) -> None:
        self._engine.close()
