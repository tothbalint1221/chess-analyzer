import chess

from chess_analyzer.analysis.recognizer import OpeningRecognizer
from chess_analyzer.domain import Line, Opening, Repertoire
from chess_analyzer.openings.lichess_tsv_repository import line_id
from chess_analyzer.openings.repository import OpeningRepository, UnknownOpeningError
from chess_analyzer.storage import RepertoireStore

UNNAMED = "Other lines"


def to_opening(repertoire: Repertoire, recognizer: OpeningRecognizer) -> Opening:
    """The repertoire as an opening, so the trainer, the picker and the stats use it like a catalog one.
    Each line is named after the last catalog position it reaches (e.g. 'Advance Variation'),
    grouped by that opening's name; a line that reaches none is 'Line N' under 'Other lines'."""
    lines, used = [], set()
    for number, moves in enumerate(repertoire.lines, start=1):
        named = recognizer.recognize(list(moves))
        name, variation = (named.line_name, named.opening_name) if named else (f"Line {number}", UNNAMED)
        if name in used:
            name = f"{name} ({number})"
        used.add(name)
        pgn = chess.Board().variation_san([chess.Move.from_uci(move) for move in moves])
        lines.append(Line(line_id(moves), name, moves, variation=variation, pgn=pgn))
    return Opening(repertoire.id, repertoire.name, tuple(lines), custom=True)


class RepertoireOpeningRepository(OpeningRepository):
    """The profile's repertoires as openings. Reads the store every time, so a saved change shows at once."""

    def __init__(self, store: RepertoireStore, recognizer: OpeningRecognizer) -> None:
        self._store = store
        self._recognizer = recognizer

    def all(self) -> list[Opening]:
        openings = [to_opening(repertoire, self._recognizer) for repertoire in self._store.repertoires()]
        return sorted(openings, key=lambda opening: opening.name.lower())

    def get(self, opening_id: str) -> Opening:
        for repertoire in self._store.repertoires():
            if repertoire.id == opening_id:
                return to_opening(repertoire, self._recognizer)
        raise UnknownOpeningError(f"No opening '{opening_id}'")


class CompositeOpeningRepository(OpeningRepository):
    """Several sources as one: the catalog and the player's repertoires. Ids never collide,
    because repertoire ids start with 'my-' and catalog ids are slugs of opening names."""

    def __init__(self, *sources: OpeningRepository) -> None:
        self._sources = sources

    def all(self) -> list[Opening]:
        return sorted((opening for source in self._sources for opening in source.all()), key=lambda opening: opening.name)

    def get(self, opening_id: str) -> Opening:
        for source in self._sources:
            try:
                return source.get(opening_id)
            except UnknownOpeningError:
                continue
        raise UnknownOpeningError(f"No opening '{opening_id}'")
