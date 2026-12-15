import chess

from chess_analyzer.domain import RecognizedOpening
from chess_analyzer.openings import OpeningRepository


def position_key(board: chess.Board) -> str:
    """The position without move counters, so transpositions match."""
    return board.epd()


class OpeningRecognizer:
    """Names a position from the opening catalog. Matches positions, not move orders,
    so a transposition into a known line is recognized too. The index is built on first use."""

    def __init__(self, repository: OpeningRepository) -> None:
        self._repository = repository
        self._index: dict[str, RecognizedOpening] | None = None

    def recognize(self, moves: list[str]) -> RecognizedOpening | None:
        """The last named position along the moves. ValueError on an illegal move."""
        index = self._built_index()
        board = chess.Board()
        found = None
        for ply, move in enumerate(moves, start=1):
            try:
                board.push_uci(move)
            except ValueError:
                raise ValueError(f"Illegal move {move!r} at ply {ply}") from None
            named = index.get(position_key(board))
            if named is not None:
                found = RecognizedOpening(named.opening_id, named.opening_name, named.line_id, named.line_name, ply)
        return found

    def _built_index(self) -> dict[str, RecognizedOpening]:
        if self._index is None:
            index: dict[str, RecognizedOpening] = {}
            for opening in self._repository.all():
                for line in opening.lines:
                    board = chess.Board()
                    for move in line.moves:
                        board.push_uci(move)
                    # The first name in catalog order wins when two lines reach the same position.
                    index.setdefault(
                        position_key(board),
                        RecognizedOpening(opening.id, opening.name, line.id, line.name, line.move_count),
                    )
            self._index = index
        return self._index
