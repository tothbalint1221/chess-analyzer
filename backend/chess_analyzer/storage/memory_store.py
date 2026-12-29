import random
from collections import Counter
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from typing import Any

from chess_analyzer.domain import Game, GameReview, Puzzle, PuzzleAttempt, PuzzleRating, Repertoire, TrainingResult
from chess_analyzer.domain.puzzle import CATALOG_SOURCES
from chess_analyzer.domain.review import QUEUED, RUNNING
from chess_analyzer.domain.woodpecker import Cycle, CycleResult, WoodpeckerRun, WoodpeckerSet
from chess_analyzer.storage.profile_store import ActiveRunError, CycleExistsError, ProfileStore, merge_settings
from chess_analyzer.locking import synchronized


@synchronized
class InMemoryProfileStore(ProfileStore):
    """Keeps nothing after a restart. For tests."""

    def __init__(self) -> None:
        self._settings: dict[str, Any] | None = None
        self._favorites: list[str] = []
        self._results: list[TrainingResult] = []
        self._repertoires: dict[str, Repertoire] = {}
        self._games: dict[str, Game] = {}
        self._clocks_filled = False
        self._reviews: dict[str, GameReview] = {}
        self._claims: dict[str, tuple[str, datetime]] = {}
        """game id: the worker holding its review and when it last renewed the hold. Not saved."""
        self._puzzles: dict[str, Puzzle] = {}
        self._attempts: list[PuzzleAttempt] = []
        self._puzzle_rating: PuzzleRating | None = None
        self._woodpecker_sets: dict[tuple[str, int], WoodpeckerSet] = {}
        self._runs: dict[int, WoodpeckerRun] = {}
        self._cycles: dict[tuple[int, int], Cycle] = {}
        self._cycle_results: list[CycleResult] = []

    def settings(self) -> dict[str, Any] | None:
        return self._settings

    def save_settings(self, settings: dict[str, Any]) -> None:
        self._settings = settings

    def update_settings(self, changes: dict[str, Any]) -> dict[str, Any]:
        self._settings = merge_settings(self._settings, changes)
        return self._settings

    def favorites(self) -> list[str]:
        return list(self._favorites)

    def add_favorite(self, key: str) -> None:
        if key not in self._favorites:
            self._favorites.append(key)

    def remove_favorite(self, key: str) -> None:
        if key in self._favorites:
            self._favorites.remove(key)

    def add_result(self, result: TrainingResult) -> None:
        self._results.append(result)

    def results(self) -> list[TrainingResult]:
        return list(self._results)

    def repertoires(self) -> list[Repertoire]:
        return list(self._repertoires.values())

    def save_repertoire(self, repertoire: Repertoire) -> None:
        self._repertoires[repertoire.id] = repertoire

    def delete_repertoire(self, repertoire_id: str) -> None:
        self._repertoires.pop(repertoire_id, None)

    def games(self, limit: int, offset: int) -> list[Game]:
        newest = sorted(self._games.values(), key=lambda game: (game.played_at or game.imported_at, game.id), reverse=True)
        return newest[offset:offset + limit]

    def game_count(self) -> int:
        return len(self._games)

    def game(self, game_id: str) -> Game | None:
        return self._games.get(game_id)

    def add_games(self, games: list[Game]) -> list[str]:
        added = []
        for game in games:
            saved = self._games.get(game.id)
            if saved is None:
                self._games[game.id] = game
                added.append(game.id)
            elif saved.clocks is None and game.clocks is not None:
                self._games[game.id] = replace(saved, clocks=game.clocks)
                self._clocks_filled = True
        return added

    def review(self, game_id: str) -> GameReview | None:
        return self._reviews.get(game_id)

    def save_review(self, review: GameReview) -> None:
        self._reviews[review.game_id] = review

    def review_states(self, game_ids: list[str]) -> dict[str, tuple[str, int]]:
        return {game_id: (self._reviews[game_id].status, len(self._reviews[game_id].moves))
                for game_id in game_ids if game_id in self._reviews}

    def pending_reviews(self) -> list[str]:
        return [review.game_id for review in self._reviews.values() if review.status in (QUEUED, RUNNING)]

    def claim_review(self, worker: str, lease: timedelta) -> str | None:
        now = datetime.now(timezone.utc)

        def free(game_id: str) -> bool:
            holder, at = self._claims.get(game_id, (worker, now))
            return holder == worker or now - at > lease

        candidates = [self._games[game_id] for game_id in self.pending_reviews()
                      if game_id in self._games and free(game_id)]
        if not candidates:
            return None
        newest = max(candidates, key=lambda game: (game.played_at or game.imported_at, game.id))
        self._claims[newest.id] = (worker, now)
        return newest.id

    def take_review(self, review: GameReview, worker: str) -> None:
        self._claims[review.game_id] = (worker, datetime.now(timezone.utc))
        self.save_review(review)

    def reclaim_review(self, game_id: str, worker: str) -> None:
        if game_id in self.pending_reviews():
            self._claims[game_id] = (worker, datetime.now(timezone.utc))

    def save_claimed(self, review: GameReview, worker: str) -> bool:
        holder = self._claims.get(review.game_id, (worker,))[0]
        if holder != worker:
            return False
        self._claims[review.game_id] = (worker, datetime.now(timezone.utc))
        self.save_review(review)
        return True

    def puzzle(self, puzzle_id: str) -> Puzzle | None:
        return self._puzzles.get(puzzle_id)

    def add_puzzles(self, puzzles: list[Puzzle]) -> int:
        added = 0
        for puzzle in puzzles:
            if puzzle.id not in self._puzzles:
                self._puzzles[puzzle.id] = puzzle
                added += 1
        return added

    def puzzle_count(self) -> int:
        return len(self._puzzles)

    def theme_counts(self) -> dict[str, int]:
        return dict(Counter(theme for puzzle in self._puzzles.values() if puzzle.source in CATALOG_SOURCES
                            for theme in puzzle.themes))

    def find_puzzle(self, rating_min: int, rating_max: int, themes: list[str], failed: bool) -> Puzzle | None:
        if failed:
            clean = {attempt.puzzle_id: attempt.solved and not attempt.hinted for attempt in self._attempts}
            ids = [puzzle_id for puzzle_id, solved in clean.items() if not solved]
        else:
            tried = {attempt.puzzle_id for attempt in self._attempts}
            ids = [puzzle_id for puzzle_id in self._puzzles if puzzle_id not in tried]
        wanted = set(themes)
        found = [self._puzzles[puzzle_id] for puzzle_id in ids
                 if self._puzzles[puzzle_id].source in CATALOG_SOURCES
                 and rating_min <= self._puzzles[puzzle_id].rating <= rating_max
                 and (not wanted or wanted & set(self._puzzles[puzzle_id].themes))]
        return random.choice(found) if found else None

    def puzzle_rating(self) -> PuzzleRating | None:
        return self._puzzle_rating

    def attempted(self, puzzle_id: str) -> bool:
        return any(attempt.puzzle_id == puzzle_id for attempt in self._attempts)

    def add_attempt(self, puzzle_id: str, solved: bool, hinted: bool, seconds: float,
                    before: PuzzleRating, after: PuzzleRating) -> PuzzleAttempt:
        attempt = PuzzleAttempt(len(self._attempts) + 1, puzzle_id, solved, hinted, seconds,
                                before.rating, after.rating, datetime.now(timezone.utc))
        self._attempts.append(attempt)
        self._puzzle_rating = after
        return attempt

    def attempts(self, limit: int, before: int | None) -> list[PuzzleAttempt]:
        newest = [attempt for attempt in reversed(self._attempts) if before is None or attempt.id < before]
        return newest[:limit]

    def theme_scores(self) -> dict[str, tuple[int, int]]:
        scores: dict[str, tuple[int, int]] = {}
        for attempt in self._attempts:
            for theme in self._puzzles[attempt.puzzle_id].themes:
                tried, solved = scores.get(theme, (0, 0))
                scores[theme] = (tried + 1, solved + attempt.solved)
        return scores

    def save_woodpecker_set(self, woodpecker_set: WoodpeckerSet) -> bool:
        key = (woodpecker_set.id, woodpecker_set.version)
        if key in self._woodpecker_sets:
            return False
        missing = [entry.puzzle_id for entry in woodpecker_set.entries if entry.puzzle_id not in self._puzzles]
        if missing:
            raise KeyError(f"Not in the catalog: {missing[:5]}")
        self._woodpecker_sets[key] = woodpecker_set
        return True

    def woodpecker_sets(self) -> list[WoodpeckerSet]:
        return list(self._woodpecker_sets.values())

    def woodpecker_set(self, set_id: str, version: int) -> WoodpeckerSet | None:
        return self._woodpecker_sets.get((set_id, version))

    def start_run(self, set_id: str, version: int, at: datetime, planned_days: int) -> WoodpeckerRun:
        if any(not run.finished for run in self._runs.values()):
            raise ActiveRunError("An unfinished Woodpecker run exists")
        run = WoodpeckerRun(max(self._runs, default=0) + 1, set_id, version, at)
        self._runs[run.id] = run
        self._cycles[(run.id, 1)] = Cycle(run.id, 1, planned_days, at)
        return run

    def latest_run(self) -> WoodpeckerRun | None:
        return self._runs[max(self._runs)] if self._runs else None

    def woodpecker_run(self, run_id: int) -> WoodpeckerRun | None:
        return self._runs.get(run_id)

    def cycles(self, run_id: int) -> list[Cycle]:
        return sorted((cycle for (run, _), cycle in self._cycles.items() if run == run_id), key=lambda c: c.number)

    def add_cycle(self, run_id: int, number: int, planned_days: int, at: datetime) -> Cycle:
        if (run_id, number) in self._cycles:
            raise CycleExistsError(f"Cycle {number} of run {run_id} exists")
        cycle = Cycle(run_id, number, planned_days, at)
        self._cycles[(run_id, number)] = cycle
        return cycle

    def close_cycle(self, run_id: int, number: int, at: datetime, end_reason: str | None) -> None:
        self._cycles[(run_id, number)] = replace(self._cycles[(run_id, number)], finished_at=at)
        if end_reason:
            self._runs[run_id] = replace(self._runs[run_id], finished_at=at, end_reason=end_reason)

    def cycle_results(self, run_id: int, cycle: int | None = None) -> list[CycleResult]:
        return [result for result in self._cycle_results
                if result.run_id == run_id and (cycle is None or result.cycle == cycle)]

    def add_cycle_result(self, result: CycleResult) -> bool:
        if any((r.run_id, r.cycle, r.puzzle_id) == (result.run_id, result.cycle, result.puzzle_id)
               for r in self._cycle_results):
            return False
        self._cycle_results.append(result)
        return True
