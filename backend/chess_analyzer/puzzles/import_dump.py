"""Picks a fixed set of puzzles from the Lichess puzzle database (CC0, database.lichess.org) and adds
it to the catalog of the store the server uses: DATABASE_URL, or else the local JSON profile.

    python -m chess_analyzer.puzzles.import_dump --from .local/puzzles/lichess_db_puzzle.csv.zst --dry-run

The pick is the same on every run (it orders puzzles by a hash of their id, not by chance), so running
it again, or on another computer, adds nothing new. Only well-tested puzzles are kept, the same number
from every 100-point rating band, and at least THEME_MINIMUM of every theme, rare ones included."""

import argparse
import csv
import heapq
import sys
import zlib
from collections.abc import Iterable, Iterator
from pathlib import Path

from chess_analyzer.domain import Puzzle
from chess_analyzer.domain.puzzle import LICHESS

DEFAULT_COUNT = 100_000
THEME_MINIMUM = 300
BAND = 100
MAX_DEVIATION = 90
"""Lichess's uncertainty about the puzzle's rating; higher means it is not settled yet."""
MIN_POPULARITY = 70
"""Lichess's -100..100 vote of players; low means many found the puzzle wrong or dull."""
MIN_PLAYS = 50
BATCH = 5000


def read_rows(path: Path) -> Iterator[dict[str, str]]:
    """The rows of the .csv, or of the .csv.zst as Lichess serves it, without unpacking it to disk."""
    if path.suffix == ".zst":
        from compression import zstd  # Python 3.14

        handle = zstd.open(path, "rt", encoding="utf-8", newline="")
    else:
        handle = path.open(encoding="utf-8", newline="")
    with handle:
        yield from csv.DictReader(handle)


def puzzle_from_row(row: dict[str, str]) -> Puzzle:
    return Puzzle(
        id=row["PuzzleId"], fen=row["FEN"], moves=tuple(row["Moves"].split()), rating=int(row["Rating"]),
        themes=tuple(row["Themes"].split()), source=LICHESS, rating_deviation=int(row["RatingDeviation"]),
        popularity=int(row["Popularity"]), plays=int(row["NbPlays"]),
    )


def good(puzzle: Puzzle) -> bool:
    return (puzzle.rating_deviation <= MAX_DEVIATION and puzzle.popularity >= MIN_POPULARITY
            and puzzle.plays >= MIN_PLAYS)


def order(puzzle: Puzzle) -> int:
    return zlib.crc32(puzzle.id.encode())


class Lowest:
    """Keeps the size puzzles with the lowest order seen so far."""

    def __init__(self, size: int) -> None:
        self.size = size
        self._heap: list[tuple[int, str, Puzzle]] = []

    def offer(self, key: int, puzzle: Puzzle) -> None:
        item = (-key, puzzle.id, puzzle)
        if len(self._heap) < self.size:
            heapq.heappush(self._heap, item)
        elif item > self._heap[0]:
            heapq.heapreplace(self._heap, item)

    def sorted(self) -> list[Puzzle]:
        return [puzzle for _, _, puzzle in sorted(self._heap, reverse=True)]


def pick(puzzles: Iterable[Puzzle], count: int = DEFAULT_COUNT, theme_minimum: int = THEME_MINIMUM) -> list[Puzzle]:
    """The count puzzles to keep, in one pass over the file."""
    # Made for the dump's ~27 bands: room for an even share plus spares. Far fewer bands would leave
    # the pick short of count, and main() prints how many it got.
    band_size = max(count // 15, 1)
    bands: dict[int, Lowest] = {}
    themes: dict[str, Lowest] = {}
    for puzzle in puzzles:
        if not good(puzzle):
            continue
        key = order(puzzle)
        # Each band keeps spare puzzles, in case the theme minimum already took some of its own.
        bands.setdefault(puzzle.rating // BAND, Lowest(band_size)).offer(key, puzzle)
        for theme in puzzle.themes:
            themes.setdefault(theme, Lowest(theme_minimum)).offer(key, puzzle)

    chosen: dict[str, Puzzle] = {}
    for lowest in themes.values():
        for puzzle in lowest.sorted():
            chosen[puzzle.id] = puzzle
    # The rest is shared out evenly; a band with too few puzzles leaves its share to the others.
    queues = {band: [puzzle for puzzle in lowest.sorted() if puzzle.id not in chosen] for band, lowest in bands.items()}
    while len(chosen) < count and any(queues.values()):
        open_bands = [band for band, queue in queues.items() if queue]
        share = max(1, (count - len(chosen)) // len(open_bands))
        for band in sorted(open_bands):
            taken, queues[band] = queues[band][:share], queues[band][share:]
            for puzzle in taken[:count - len(chosen)]:
                chosen[puzzle.id] = puzzle
    return list(chosen.values())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Add a fixed set of Lichess puzzles to the puzzle catalog.")
    parser.add_argument("--from", dest="source", type=Path, required=True,
                        help="lichess_db_puzzle.csv.zst (or .csv) from database.lichess.org")
    parser.add_argument("--count", type=int, default=DEFAULT_COUNT)
    parser.add_argument("--dry-run", action="store_true", help="only show what would be picked")
    args = parser.parse_args(argv)
    if not args.source.exists():
        print(f"No file at {args.source}.", file=sys.stderr)
        return 2

    chosen = pick((puzzle_from_row(row) for row in read_rows(args.source)), args.count)
    bands = sorted({puzzle.rating // BAND * BAND for puzzle in chosen})
    print(f"Picked {len(chosen)} puzzles, rated {bands[0]}..{bands[-1] + BAND - 1}." if chosen else "Picked nothing.")
    if args.dry_run:
        return 0

    from chess_analyzer.facade.factory import create_profile_store

    store = create_profile_store()
    try:
        added = 0
        for start in range(0, len(chosen), BATCH):
            added += store.add_puzzles(chosen[start:start + BATCH])
            print(f"  {min(start + BATCH, len(chosen))}/{len(chosen)}", flush=True)
    finally:
        store.close()
    print(f"Added {added} puzzles ({len(chosen) - added} were there already).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
