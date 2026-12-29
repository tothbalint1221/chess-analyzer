import json
import os
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from chess_analyzer.domain import Game, GameReview, Puzzle, PuzzleAttempt, PuzzleRating, Repertoire, TrainingResult
from chess_analyzer.domain.woodpecker import Cycle, CycleResult, SetEntry, WoodpeckerRun, WoodpeckerSet
from chess_analyzer.storage.memory_store import InMemoryProfileStore
from chess_analyzer.storage.profile_store import move_from_json
from chess_analyzer.locking import synchronized

DEFAULT_PROFILE_FILE = Path(__file__).resolve().parents[2] / ".local" / "profile.json"


def game_to_json(game: Game) -> dict[str, Any]:
    return {**asdict(game), "moves": list(game.moves), "clocks": list(game.clocks) if game.clocks else None, "imported_at": game.imported_at.isoformat(),
            "played_at": game.played_at.isoformat() if game.played_at else None}


def game_from_json(item: dict[str, Any]) -> Game:
    clocks = item.get("clocks")
    return Game(**{**item, "clocks": tuple(clocks) if clocks is not None else None, "moves": tuple(item["moves"]), "imported_at": datetime.fromisoformat(item["imported_at"]),
                   "played_at": datetime.fromisoformat(item["played_at"]) if item["played_at"] else None})


def review_to_json(review: GameReview) -> dict[str, Any]:
    return {**asdict(review), "moves": [asdict(move) for move in review.moves],
            "accuracy": list(review.accuracy) if review.accuracy else None, "updated_at": review.updated_at.isoformat()}


def review_from_json(item: dict[str, Any]) -> GameReview:
    moves = tuple(move_from_json(move) for move in item["moves"])
    return GameReview(**{**item, "moves": moves, "accuracy": tuple(item["accuracy"]) if item["accuracy"] else None,
                         "updated_at": datetime.fromisoformat(item["updated_at"])})


@synchronized
class JsonFileProfileStore(InMemoryProfileStore):
    """The local profile in one JSON file, used when the app runs without a database.
    Reads the file once, rewrites it after every change. Imported games go to a second file
    next to it (profile-games.json), and each game review to its own small file in profile-reviews/,
    so saving a review in progress writes little."""

    def __init__(self, path: Path = DEFAULT_PROFILE_FILE) -> None:
        super().__init__()
        self._path = Path(path)
        if self._path.exists():
            data = json.loads(self._path.read_text(encoding="utf-8"))
            self._settings = data.get("settings")
            self._favorites = list(data.get("favorites", []))
            self._results = [
                TrainingResult(**{**item, "finished_at": datetime.fromisoformat(item["finished_at"])})
                for item in data.get("results", [])
            ]
            for item in data.get("repertoires", []):
                repertoire = Repertoire(
                    item["id"], item["name"], tuple(tuple(line) for line in item["lines"]),
                    datetime.fromisoformat(item["created_at"]), datetime.fromisoformat(item["updated_at"]),
                )
                self._repertoires[repertoire.id] = repertoire
            self._attempts = [PuzzleAttempt(**{**item, "at": datetime.fromisoformat(item["at"])})
                              for item in data.get("puzzle_attempts", [])]
            if data.get("puzzle_rating"):
                self._puzzle_rating = PuzzleRating(**data["puzzle_rating"])
            for item in data.get("woodpecker_runs", []):
                run = WoodpeckerRun(**{**item, "started_at": datetime.fromisoformat(item["started_at"]),
                                       "finished_at": optional_time(item["finished_at"])})
                self._runs[run.id] = run
            for item in data.get("woodpecker_cycles", []):
                cycle = Cycle(**{**item, "started_at": datetime.fromisoformat(item["started_at"]),
                                 "finished_at": optional_time(item["finished_at"])})
                self._cycles[(cycle.run_id, cycle.number)] = cycle
            self._cycle_results = [CycleResult(**{**item, "at": datetime.fromisoformat(item["at"])})
                                   for item in data.get("woodpecker_results", [])]
        self._games_path = self._path.with_name(f"{self._path.stem}-games.json")
        if self._games_path.exists():
            for item in json.loads(self._games_path.read_text(encoding="utf-8")).get("games", []):
                game = game_from_json(item)
                self._games[game.id] = game
        self._puzzles_path = self._path.with_name(f"{self._path.stem}-puzzles.json")
        if self._puzzles_path.exists():
            for item in json.loads(self._puzzles_path.read_text(encoding="utf-8")).get("puzzles", []):
                puzzle = Puzzle(**{**item, "moves": tuple(item["moves"]), "themes": tuple(item["themes"]),
                                   "history": tuple(item.get("history", ()))})
                self._puzzles[puzzle.id] = puzzle
        self._sets_path = self._path.with_name(f"{self._path.stem}-woodpecker.json")
        if self._sets_path.exists():
            for item in json.loads(self._sets_path.read_text(encoding="utf-8")).get("sets", []):
                entries = tuple(SetEntry(**entry) for entry in item["entries"])
                self._woodpecker_sets[(item["id"], item["version"])] = WoodpeckerSet(**{**item, "entries": entries})
        self._reviews_dir = self._path.with_name(f"{self._path.stem}-reviews")
        for review_file in sorted(self._reviews_dir.glob("*.json")) if self._reviews_dir.is_dir() else []:
            review = review_from_json(json.loads(review_file.read_text(encoding="utf-8")))
            self._reviews[review.game_id] = review

    def save_settings(self, settings: dict[str, Any]) -> None:
        super().save_settings(settings)
        self._write()

    def update_settings(self, changes: dict[str, Any]) -> dict[str, Any]:
        merged = super().update_settings(changes)
        self._write()
        return merged

    def add_favorite(self, key: str) -> None:
        super().add_favorite(key)
        self._write()

    def remove_favorite(self, key: str) -> None:
        super().remove_favorite(key)
        self._write()

    def add_result(self, result: TrainingResult) -> None:
        super().add_result(result)
        self._write()

    def save_repertoire(self, repertoire: Repertoire) -> None:
        super().save_repertoire(repertoire)
        self._write()

    def delete_repertoire(self, repertoire_id: str) -> None:
        super().delete_repertoire(repertoire_id)
        self._write()

    def add_games(self, games: list[Game]) -> list[str]:
        added = super().add_games(games)
        if added or self._clocks_filled:
            self._clocks_filled = False
            write_json(self._games_path, {"games": [game_to_json(game) for game in self._games.values()]})
        return added

    def save_review(self, review: GameReview) -> None:
        super().save_review(review)
        write_json(self._reviews_dir / f"{review.game_id}.json", review_to_json(review))

    def add_puzzles(self, puzzles: list[Puzzle]) -> int:
        added = super().add_puzzles(puzzles)
        if added:
            write_json(self._puzzles_path, {"puzzles": [
                {**asdict(puzzle), "moves": list(puzzle.moves), "themes": list(puzzle.themes)}
                for puzzle in self._puzzles.values()
            ]})
        return added

    def add_attempt(self, puzzle_id: str, solved: bool, hinted: bool, seconds: float,
                    before: PuzzleRating, after: PuzzleRating) -> PuzzleAttempt:
        attempt = super().add_attempt(puzzle_id, solved, hinted, seconds, before, after)
        self._write()
        return attempt

    def save_woodpecker_set(self, woodpecker_set: WoodpeckerSet) -> bool:
        saved = super().save_woodpecker_set(woodpecker_set)
        if saved:
            write_json(self._sets_path, {"sets": [
                {**asdict(item), "entries": [asdict(entry) for entry in item.entries]}
                for item in self._woodpecker_sets.values()
            ]})
        return saved

    def start_run(self, set_id: str, version: int, at: datetime, planned_days: int) -> WoodpeckerRun:
        run = super().start_run(set_id, version, at, planned_days)
        self._write()
        return run

    def add_cycle(self, run_id: int, number: int, planned_days: int, at: datetime) -> Cycle:
        cycle = super().add_cycle(run_id, number, planned_days, at)
        self._write()
        return cycle

    def close_cycle(self, run_id: int, number: int, at: datetime, end_reason: str | None) -> None:
        super().close_cycle(run_id, number, at, end_reason)
        self._write()

    def add_cycle_result(self, result: CycleResult) -> bool:
        added = super().add_cycle_result(result)
        if added:
            self._write()
        return added

    def _write(self) -> None:
        data = {
            "settings": self._settings,
            "favorites": self._favorites,
            "results": [{**asdict(result), "finished_at": result.finished_at.isoformat()} for result in self._results],
            "repertoires": [
                {"id": item.id, "name": item.name, "lines": [list(line) for line in item.lines],
                 "created_at": item.created_at.isoformat(), "updated_at": item.updated_at.isoformat()}
                for item in self._repertoires.values()
            ],
            "puzzle_rating": asdict(self._puzzle_rating) if self._puzzle_rating else None,
            "puzzle_attempts": [{**asdict(attempt), "at": attempt.at.isoformat()} for attempt in self._attempts],
            "woodpecker_runs": [{**asdict(run), "started_at": run.started_at.isoformat(),
                                 "finished_at": optional_iso(run.finished_at)} for run in self._runs.values()],
            "woodpecker_cycles": [{**asdict(cycle), "started_at": cycle.started_at.isoformat(),
                                   "finished_at": optional_iso(cycle.finished_at)} for cycle in self._cycles.values()],
            "woodpecker_results": [{**asdict(result), "at": result.at.isoformat()} for result in self._cycle_results],
        }
        write_json(self._path, data)


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, indent=1), encoding="utf-8")
    os.replace(temporary, path)  # never leaves a half-written file


def optional_time(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def optional_iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None
