"""Where Woodpecker sets come from, and loading one into the profile store.

    python -m chess_analyzer.woodpecker.sets backend/.local/woodpecker/woodpecker.json [--id woodpecker] [--version 1]
"""
import argparse
import json
from abc import ABC, abstractmethod
from pathlib import Path

from chess_analyzer.domain import Puzzle
from chess_analyzer.domain.puzzle import FAMOUS, LICHESS, POLGAR
from chess_analyzer.domain.woodpecker import LEVELS, SetEntry, WoodpeckerSet
from chess_analyzer.storage import ProfileStore

SOURCES = (LICHESS, POLGAR, FAMOUS)


class SetSource(ABC):
    """Gives a set and the puzzles it needs. Another source (e.g. the profile's own games) is a subclass."""

    @abstractmethod
    def load(self) -> tuple[WoodpeckerSet, list[Puzzle]]: ...


def puzzle_id(source: str, source_id: str) -> str:
    """Lichess ids stay as they are, so a puzzle already in the catalog is shared."""
    return source_id if source == LICHESS else f"{source}-{source_id}"


class JsonSetSource(SetSource):
    """The selection file: a list in solving order, each item with level, source, source_id, fen (the player
    to move), solution (UCI, the player's move first), themes and rating (null outside Lichess)."""

    def __init__(self, path: Path, set_id: str, version: int, title: str) -> None:
        self._path = Path(path)
        self._id = set_id
        self._version = version
        self._title = title

    def load(self) -> tuple[WoodpeckerSet, list[Puzzle]]:
        items = json.loads(self._path.read_text(encoding="utf-8"))
        puzzles, entries = [], []
        for position, item in enumerate(items, 1):
            if item["source"] not in SOURCES or item["level"] not in LEVELS or not item["solution"]:
                raise ValueError(f"Item {position}: unknown source or level, or no solution")
            key = puzzle_id(item["source"], item["source_id"])
            puzzles.append(Puzzle(key, item["fen"], tuple(item["solution"]), item.get("rating") or 0,
                                  tuple(item.get("themes", ())), item["source"], opponent_first=False))
            entries.append(SetEntry(position, key, item["level"]))
        if len({entry.puzzle_id for entry in entries}) != len(entries):
            raise ValueError("A puzzle is in the set twice")
        return WoodpeckerSet(self._id, self._version, self._title, tuple(entries)), puzzles


def load_set(store: ProfileStore, source: SetSource) -> tuple[int, bool]:
    """Adds the missing puzzles (a saved puzzle is never changed) and the set. Returns how many puzzles
    were new and whether the set version was new; running it twice changes nothing."""
    woodpecker_set, puzzles = source.load()
    added = store.add_puzzles(puzzles)
    return added, store.save_woodpecker_set(woodpecker_set)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Load a Woodpecker set into the profile store")
    parser.add_argument("path", type=Path)
    parser.add_argument("--id", default="woodpecker")
    parser.add_argument("--version", type=int, default=1)
    parser.add_argument("--title", default="Woodpecker 1128: Polgár + Lichess + famous games")
    args = parser.parse_args(argv)
    from chess_analyzer.facade.factory import create_profile_store

    store = create_profile_store()
    try:
        added, created = load_set(store, JsonSetSource(args.path, args.id, args.version, args.title))
    finally:
        store.close()
    print(f"{added} new puzzles; set {args.id} v{args.version} {'saved' if created else 'already there'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
