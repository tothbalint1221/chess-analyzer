import os
import socket
import threading
import time
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone

import chess

from chess_analyzer.analysis import Engine, EngineUnavailableError, OpeningRecognizer
from chess_analyzer.domain import Evaluation, Game, GameReview, ReviewedMove, Score
from chess_analyzer.domain.review import DONE, FAILED, QUEUED, RUNNING
from chess_analyzer.games.accuracy import game_accuracy, mover_expectations
from chess_analyzer.games.ideas import Idea, ideas
from chess_analyzer.games.labels import ERRORS, LABEL_RULES, MoveContext
from chess_analyzer.games.motifs import Motif, motifs
from chess_analyzer.games.pgn import is_standard_start
from chess_analyzer.services.game_service import MAX_GAMES, InvalidGameRequestError, UnknownGameError
from chess_analyzer.storage import GameStore, ReviewStore

MIN_DEPTH = 5
MAX_DEPTH = 30
SAVE_EVERY = 10
"""A review in progress is saved every this many plies, so a restart loses little."""
LEASE = timedelta(minutes=5)
"""A server holds the review it works on this long without renewing; after that another may take it."""
RENEW_AFTER = 60.0
"""Seconds between saves at the latest, which also renews the hold on slow, deep reviews."""
WORKER_ENV = "CHESS_ANALYZER_WORKER"


def default_worker() -> str:
    """This computer's name, the same after a restart, so it continues its own reviews at once."""
    return os.environ.get(WORKER_ENV) or socket.gethostname() or "local"


class ReviewUnavailableError(RuntimeError):
    """Games cannot be reviewed now: there is no engine. reason is always no_engine."""

    reason = "no_engine"


class UnknownReviewError(KeyError):
    """The game has not been reviewed or queued for a review."""


@dataclass(frozen=True)
class ReviewState:
    status: str
    progress: float
    """0..1"""


def terminal_score(board: chess.Board) -> Score:
    return Score(None, 0) if board.is_checkmate() else Score(0, None)


def best_score(evaluation: Evaluation, board: chess.Board) -> tuple[Score, str | None, Score | None]:
    """The score with best play, the engine's move and the score of its second line."""
    if not evaluation.lines:
        return terminal_score(board), None, None
    first = evaluation.lines[0]
    second = evaluation.lines[1] if len(evaluation.lines) > 1 else None
    return (Score(first.score_cp, first.mate), first.moves[0] if first.moves else None,
            Score(second.score_cp, second.mate) if second else None)


class ReviewService:
    """Reviews saved games with its own Stockfish process, one game at a time in a background
    thread, newest game first. The analysis page keeps its own engine, so the two never stop
    each other. Queued and unfinished reviews continue after a restart."""

    def __init__(self, store: GameStore, reviews: ReviewStore, engine: Engine, recognizer: OpeningRecognizer,
                 worker: str | None = None) -> None:
        self._worker = worker or default_worker()
        self._store = store
        self._reviews = reviews
        self._engine = engine
        self._recognizer = recognizer
        self._wake = threading.Event()
        self._stopping = False
        self._lock = threading.Lock()
        self._live: GameReview | None = None
        self._cancelled: str | None = None
        self._thread: threading.Thread | None = None
        if engine.name is not None and reviews.pending_reviews():
            self._start()

    def request(self, game_id: str, depth: int, rules: str) -> ReviewState:
        game = self._game(game_id)
        self._check(depth, rules)
        try:
            current = self.review(game_id)
        except UnknownReviewError:
            current = None
        same = current is not None and current.depth == depth and current.rules == rules
        if same and current.status == DONE:
            return self._state(current, game)
        if same and current.status != FAILED:
            # Asked again while queued or running, maybe on another computer: take it over here and
            # continue from the plies already saved.
            self._reviews.reclaim_review(game_id, self._worker)
            self._start()
            return self._state(current, game)
        review = GameReview(game_id, QUEUED, depth, rules, (), None, datetime.now(timezone.utc))
        with self._lock:
            if self._live is not None and self._live.game_id == game_id:
                self._cancelled = game_id  # running with other settings: start again with these
            self._reviews.take_review(review, self._worker)
        self._start()
        return self._state(review, game)

    def request_all(self, depth: int, rules: str) -> int:
        """Queues every saved game without a review. Returns how many were queued."""
        self._check(depth, rules)
        games = self._store.games(MAX_GAMES, 0)
        reviewed = self._reviews.review_states([game.id for game in games])
        now = datetime.now(timezone.utc)
        queued = 0
        for game in games:
            if game.id not in reviewed:
                self._reviews.save_review(GameReview(game.id, QUEUED, depth, rules, (), None, now))
                queued += 1
        if queued:
            self._start()
        return queued

    def review(self, game_id: str) -> GameReview:
        with self._lock:
            if self._live is not None and self._live.game_id == game_id:
                return self._live
        review = self._reviews.review(game_id)
        if review is None:
            raise UnknownReviewError(f"Game {game_id!r} has no review")
        return review

    def motifs(self, game_id: str) -> list[list[Motif]]:
        """For each reviewed ply, what the move does on the board. Worked out on request, so older
        reviews get them too."""
        game = self._game(game_id)
        board = chess.Board(game.start_fen)
        found = []
        for move in self.review(game_id).moves:
            played = chess.Move.from_uci(move.uci)
            found.append(motifs(board, played))
            board.push(played)
        return found

    def ideas(self, game_id: str) -> list[Idea | None]:
        """For each reviewed ply, the idea its move started, such as a transposition. Worked out on
        request like the motifs."""
        return ideas(self._game(game_id).start_fen, list(self.review(game_id).moves))

    def states(self, games: list[Game]) -> dict[str, ReviewState]:
        saved = self._reviews.review_states([game.id for game in games])
        with self._lock:
            live = self._live
        states = {}
        for game in games:
            if live is not None and live.game_id == game.id:
                states[game.id] = self._state(live, game)
            elif game.id in saved:
                status, done = saved[game.id]
                states[game.id] = ReviewState(status, 1.0 if status == DONE else done / max(1, game.plies))
        return states

    def close(self) -> None:
        self._stopping = True
        self._wake.set()
        if self._thread is not None:
            self._thread.join(timeout=30)
        self._engine.close()

    def _check(self, depth: int, rules: str) -> None:
        if not MIN_DEPTH <= depth <= MAX_DEPTH:
            raise InvalidGameRequestError(f"Depth must be from {MIN_DEPTH} to {MAX_DEPTH}")
        if rules not in LABEL_RULES:
            raise InvalidGameRequestError(f"Rules must be {' or '.join(LABEL_RULES)}")
        if self._engine.name is None:
            raise ReviewUnavailableError("No chess engine is installed, so games cannot be reviewed")

    def _game(self, game_id: str) -> Game:
        game = self._store.game(game_id)
        if game is None:
            raise UnknownGameError(f"No game {game_id!r}")
        return game

    @staticmethod
    def _state(review: GameReview, game: Game) -> ReviewState:
        return ReviewState(review.status, 1.0 if review.status == DONE else len(review.moves) / max(1, game.plies))

    def _start(self) -> None:
        with self._lock:
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._work, name="game-review", daemon=True)
                self._thread.start()
        self._wake.set()

    def _work(self) -> None:
        while not self._stopping:
            self._wake.clear()
            game = self._next()
            if game is None:
                # Wakes up on a request, or in time to take over a review whose holder went quiet.
                self._wake.wait(LEASE.total_seconds() / 2)
                continue
            self._run(game)

    def _next(self) -> Game | None:
        game_id = self._reviews.claim_review(self._worker, LEASE)
        return self._store.game(game_id) if game_id is not None else None

    def _run(self, game: Game) -> None:
        review = self._reviews.review(game.id)
        if review is None:
            return
        review = replace(review, status=RUNNING)
        rules = LABEL_RULES[review.rules]
        board = chess.Board(game.start_fen)
        for move in review.moves:
            board.push_uci(move.uci)
        book_plies = self._book_plies(game)
        saved_at = time.monotonic()
        try:
            before, best, second = best_score(self._engine.evaluate(board.fen(), 2, review.depth), board)
            for ply in range(len(review.moves) + 1, game.plies + 1):
                if self._stopping:
                    self._save(replace(review, status=QUEUED))  # continue here after a restart
                    return
                with self._lock:
                    if self._cancelled == game.id:
                        self._cancelled = None
                        return
                move = chess.Move.from_uci(game.moves[ply - 1])
                san = board.san(move)
                position = board.copy(stack=False)
                board.push(move)
                if board.is_game_over():
                    after, next_best, next_second = terminal_score(board), None, None
                else:
                    after, next_best, next_second = best_score(
                        self._engine.evaluate(board.fen(), 2, review.depth), board
                    )
                erred = bool(review.moves) and review.moves[-1].label in ERRORS
                played = MoveContext(position, move, before, after, best, second, ply <= book_plies, erred)
                reviewed = ReviewedMove(ply, move.uci(), san, before, after, best, rules.label(played))
                review = replace(review, moves=review.moves + (reviewed,))
                with self._lock:
                    if self._cancelled == game.id:
                        continue  # stops at the top of the loop without saving over the new request
                    self._live = review
                    if ply % SAVE_EVERY == 0 or time.monotonic() - saved_at >= RENEW_AFTER:
                        saved_at = time.monotonic()
                        if not self._save(review):
                            return  # taken over by another server: it continues from its own copy
                before, best, second = after, next_best, next_second
            with self._lock:
                if self._cancelled != game.id:
                    self._save(replace(review, status=DONE, accuracy=self._accuracy(game, review)))
                self._cancelled = None
        except (EngineUnavailableError, ValueError):
            with self._lock:
                if self._cancelled != game.id:
                    self._save(replace(review, status=FAILED))
                self._cancelled = None
        finally:
            with self._lock:
                self._live = None

    def _save(self, review: GameReview) -> bool:
        """Saves only while this server holds the review; False when another one took it over."""
        return self._reviews.save_claimed(replace(review, updated_at=datetime.now(timezone.utc)), self._worker)

    def _book_plies(self, game: Game) -> int:
        if not is_standard_start(game.start_fen):
            return 0
        try:
            opening = self._recognizer.recognize(list(game.moves))
        except ValueError:
            return 0
        return opening.ply if opening else 0

    @staticmethod
    def _accuracy(game: Game, review: GameReview) -> tuple[float, float] | None:
        white_first = chess.Board(game.start_fen).turn == chess.WHITE
        moves = []
        for move in review.moves:
            white_moved = (move.ply % 2 == 1) == white_first
            moves.append((white_moved, *mover_expectations(move.before, move.after, white_moved)))
        return game_accuracy(moves)
