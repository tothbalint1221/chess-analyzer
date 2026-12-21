import random
from collections import Counter
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from typing import Any

from chess_analyzer.domain import Game, GameReview, Puzzle, PuzzleAttempt, PuzzleRating, Repertoire, TrainingResult
from chess_analyzer.domain.review import QUEUED, RUNNING
from chess_analyzer.storage.profile_store import ProfileStore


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

    def settings(self) -> dict[str, Any] | None:
        return self._settings

    def save_settings(self, settings: dict[str, Any]) -> None:
        self._settings = settings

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
        return dict(Counter(theme for puzzle in self._puzzles.values() for theme in puzzle.themes))

    def find_puzzle(self, rating_min: int, rating_max: int, themes: list[str], failed: bool) -> Puzzle | None:
        if failed:
            clean = {attempt.puzzle_id: attempt.solved and not attempt.hinted for attempt in self._attempts}
            ids = [puzzle_id for puzzle_id, solved in clean.items() if not solved]
        else:
            tried = {attempt.puzzle_id for attempt in self._attempts}
            ids = [puzzle_id for puzzle_id in self._puzzles if puzzle_id not in tried]
        wanted = set(themes)
        found = [self._puzzles[puzzle_id] for puzzle_id in ids
                 if rating_min <= self._puzzles[puzzle_id].rating <= rating_max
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
