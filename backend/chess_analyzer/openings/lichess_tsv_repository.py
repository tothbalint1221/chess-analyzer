import csv
import hashlib
import re
from pathlib import Path

import chess

from chess_analyzer.domain import Line, Opening
from chess_analyzer.openings.repository import OpeningRepository, UnknownOpeningError

DEFAULT_LICHESS_DIR = Path(__file__).resolve().parent.parent / "data" / "lichess"
MAIN_LINE = "Main line"


def opening_id(family: str) -> str:
    """'French Defense' -> 'french-defense'."""
    return re.sub(r"[^a-z0-9]+", "-", family.lower()).strip("-")


def line_id(moves: tuple[str, ...]) -> str:
    """Stable id from the moves alone, so a renamed line keeps its id."""
    return hashlib.sha1(" ".join(moves).encode()).hexdigest()[:10]


def pgn_to_uci(pgn: str) -> tuple[str, ...]:
    board = chess.Board()
    moves = []
    for token in pgn.split():
        if token.endswith("."):
            continue  # move number like "1." or "12."
        moves.append(board.push_san(token).uci())
    return tuple(moves)


def split_name(full_name: str) -> tuple[str, str, str]:
    """'French Defense: Advance Variation, Nimzowitsch System'
    -> family 'French Defense', name 'Advance Variation, Nimzowitsch System', variation 'Advance Variation'."""
    family, _, rest = full_name.partition(":")
    family, rest = family.strip(), rest.strip()
    if not rest:
        return family, family, MAIN_LINE
    return family, rest, rest.split(",")[0].strip()


class LichessTsvOpeningRepository(OpeningRepository):
    """Every named line of the lichess chess-openings TSV files, read once when created."""

    def __init__(self, data_dir: Path = DEFAULT_LICHESS_DIR) -> None:
        lines_by_family: dict[str, dict[str, Line]] = {}
        for path in sorted(Path(data_dir).glob("*.tsv")):
            with path.open(encoding="utf-8", newline="") as file:
                for row in csv.DictReader(file, delimiter="\t"):
                    family, name, variation = split_name(row["name"])
                    moves = pgn_to_uci(row["pgn"])
                    line = Line(line_id(moves), name, moves, variation=variation, pgn=row["pgn"])
                    # The same moves twice: keep the first name.
                    lines_by_family.setdefault(family, {}).setdefault(line.id, line)
        openings = [
            Opening(opening_id(family), family, tuple(lines.values()))
            for family, lines in lines_by_family.items()
        ]
        self._openings = {opening.id: opening for opening in openings}

    def all(self) -> list[Opening]:
        return sorted(self._openings.values(), key=lambda opening: opening.name)

    def get(self, opening_id: str) -> Opening:
        try:
            return self._openings[opening_id]
        except KeyError:
            raise UnknownOpeningError(f"No opening '{opening_id}'") from None
