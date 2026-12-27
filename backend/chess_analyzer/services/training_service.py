import hmac
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from itertools import count

from chess_analyzer.domain import MoveResult, TrainingResult
from chess_analyzer.domain.training_session import TrainingSession
from chess_analyzer.locking import synchronized
from chess_analyzer.openings import OpeningRepository
from chess_analyzer.storage import ResultStore
from chess_analyzer.training import MoveProvider


IDLE_LIMIT = 2 * 60 * 60
"""Seconds without a move or hint after which an unfinished session is dropped from memory."""


class UnknownSessionError(KeyError):
    """There is no training session with the given id."""


class _SessionIds:
    """Recognize IDs issued by this service without keeping a history of finished runs."""

    def __init__(self) -> None:
        self._key = secrets.token_bytes(32)
        self._numbers = count()

    def issue(self) -> str:
        return self._signed(f"{next(self._numbers):08x}")

    def recognizes(self, session_id: str) -> bool:
        if len(session_id) < 32 or not session_id.isascii():
            return False
        return hmac.compare_digest(session_id, self._signed(session_id[:-24]))

    def _signed(self, number: str) -> str:
        # A 96-bit tag keeps ordinary IDs at the original 32 hex characters.
        return number + hmac.digest(self._key, number.encode("ascii"), "sha256").hex()[:24]


@dataclass(frozen=True)
class TrainingStart:
    """A new training session. Same fields as the POST /api/training response."""

    session_id: str
    fen: str
    bot_move: str | None
    done: bool


@dataclass
class _Run:
    """A session and what the user did in it, until the result is saved."""

    opening_id: str
    session: TrainingSession
    touched: float
    own_moves: int = 0
    mistakes: int = 0
    hints: int = 0
    final: MoveResult | None = None
    """The last answer of a finished run whose result could not be saved yet."""


@synchronized
class TrainingService:
    """Runs opening training sessions: checks the user's moves and plays the bot's answers.
    Sessions live in memory; a finished run is saved once to the profile store, if there is one.
    A run leaves memory only once its result is saved, so a failed save can be retried by sending
    the last move again. Sessions left idle for IDLE_LIMIT are dropped."""

    def __init__(self, repository: OpeningRepository, provider: MoveProvider, store: ResultStore | None = None,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self._repository = repository
        self._provider = provider
        self._store = store
        self._clock = clock
        self._ids = _SessionIds()
        self._sessions: dict[str, _Run] = {}

    def start(self, opening_id: str, line_id: str, color: str, depth: int, start_ply: int = 0) -> TrainingStart:
        self._drop_idle()
        line = self._repository.get(opening_id).line(line_id)
        session = TrainingSession(line, color, depth, start_ply)
        bot_move = self._play_bot_move(session)
        session_id = self._ids.issue()
        if not session.done:
            self._sessions[session_id] = _Run(opening_id, session, self._clock())
        return TrainingStart(session_id, session.fen, bot_move, session.done)

    def move(self, session_id: str, move: str) -> MoveResult:
        run = self._run(session_id)
        if run is not None and run.final is not None:
            return self._finish(session_id, run, run.final)  # the save failed last time: retry it
        expected = run.session.expected_move if run else None
        if run is None or expected is None:
            raise ValueError(f"Training session '{session_id}' is already done")
        run.touched = self._clock()
        session = run.session
        if move != expected:
            run.mistakes += 1
            return MoveResult(correct=False, expected=expected, bot_move=None, fen=session.fen, done=False)
        session.play(move)
        run.own_moves += 1
        bot_move = self._play_bot_move(session)
        result = MoveResult(correct=True, expected=expected, bot_move=bot_move, fen=session.fen, done=session.done)
        return self._finish(session_id, run, result) if session.done else result

    def _finish(self, session_id: str, run: _Run, result: MoveResult) -> MoveResult:
        """Saves the result, then lets the run go. If saving fails the run stays, with its answer."""
        run.final = result
        self._save(run)
        del self._sessions[session_id]
        return result

    def _drop_idle(self) -> None:
        oldest = self._clock() - IDLE_LIMIT
        for session_id in [key for key, run in self._sessions.items() if run.touched < oldest]:
            del self._sessions[session_id]

    def hint(self, session_id: str) -> str | None:
        """The next book move the user should play, or None when the line is done."""
        run = self._run(session_id)
        if run is None:
            return None
        run.touched = self._clock()
        move = run.session.expected_move
        if move is not None:
            run.hints += 1
        return move

    def _run(self, session_id: str) -> _Run | None:
        """A valid ID with no run is a session that finished, or was dropped after IDLE_LIMIT."""
        run = self._sessions.get(session_id)
        if run is None and not self._ids.recognizes(session_id):
            raise UnknownSessionError(f"No training session '{session_id}'")
        return run

    def _save(self, run: _Run) -> None:
        """Only runs where the user played. Called when the session becomes done, and again only if that failed."""
        if self._store is None or run.own_moves == 0:
            return
        session = run.session
        self._store.add_result(TrainingResult(
            opening_id=run.opening_id,
            line_id=session.line.id,
            color=session.color,
            start_ply=session.start_ply,
            depth=session.limit,
            full=session.full,
            mistakes=run.mistakes,
            hints=run.hints,
            finished_at=datetime.now(timezone.utc),
        ))

    def _play_bot_move(self, session: TrainingSession) -> str | None:
        if session.done or not session.bot_turn:
            return None
        bot_move = self._provider.next_move(session.line, session.moves)
        if bot_move is not None:
            session.play(bot_move)
        return bot_move
