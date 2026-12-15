import json
from pathlib import Path

from chess_analyzer.domain import Line, Opening
from chess_analyzer.openings.repository import OpeningRepository, UnknownOpeningError

DEFAULT_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


class JsonOpeningRepository(OpeningRepository):
    """Reads every *.json file in a folder, one opening per file.
    Adding an opening means adding a file, no code change."""

    def __init__(self, data_dir: Path = DEFAULT_DATA_DIR) -> None:
        openings = [self._load(path) for path in sorted(Path(data_dir).glob("*.json"))]
        self._openings = {opening.id: opening for opening in openings}

    def all(self) -> list[Opening]:
        return sorted(self._openings.values(), key=lambda opening: opening.name)

    def get(self, opening_id: str) -> Opening:
        try:
            return self._openings[opening_id]
        except KeyError:
            raise UnknownOpeningError(f"No opening '{opening_id}'") from None

    @staticmethod
    def _load(path: Path) -> Opening:
        data = json.loads(path.read_text(encoding="utf-8"))
        lines = tuple(Line(line["id"], line["name"], tuple(line["moves"])) for line in data["lines"])
        return Opening(data["id"], data["name"], lines)
