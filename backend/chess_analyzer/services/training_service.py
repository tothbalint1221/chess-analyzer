from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

from chess_analyzer.domain import MoveResult, TrainingResult
from chess_analyzer.domain.training_session import TrainingSession
from chess_analyzer.openings import OpeningRepository
from chess_analyzer.storage import ProfileStore
from chess_analyzer.training import MoveProvider


class UnknownSessionError(KeyError):
    """There is no training session with the given id."""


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
    own_moves: int = 0
    mistakes: int = 0
    hints: int = 0


class TrainingService:
    """Runs opening training sessions: checks the user's moves and plays the bot's answers.
    Sessions live in memory; a finished run is saved once to the profile store, if there is one."""

    def __init__(self, repository: OpeningRepository, provider: MoveProvider, store: ProfileStore | None = None) -> None:
        self._repository = repository
        self._provider = provider
        self._store = store
        self._sessions: dict[str, _Run] = {}

    def start(self, opening_id: str, line_id: str, color: str, depth: int, start_ply: int = 0) -> TrainingStart:
        line = self._repository.get(opening_id).line(line_id)
        session = TrainingSession(line, color, depth, start_ply)
        bot_move = self._play_bot_move(session)
        session_id = uuid4().hex
        self._sessions[session_id] = _Run(opening_id, session)
        return TrainingStart(session_id, session.fen, bot_move, session.done)

    def move(self, session_id: str, move: str) -> MoveResult:
        run = self._run(session_id)
        session = run.session
        expected = session.expected_move
        if expected is None:
            raise ValueError(f"Training session '{session_id}' is already done")
        if move != expected:
            run.mistakes += 1
            return MoveResult(correct=False, expected=expected, bot_move=None, fen=session.fen, done=False)
        session.play(move)
        run.own_moves += 1
        bot_move = self._play_bot_move(session)
        if session.done:
            self._save(run)
        return MoveResult(correct=True, expected=expected, bot_move=bot_move, fen=session.fen, done=session.done)

    def hint(self, session_id: str) -> str | None:
        """The next book move the user should play, or None when the line is done."""
        run = self._run(session_id)
        move = run.session.expected_move
        if move is not None:
            run.hints += 1
        return move

    def _run(self, session_id: str) -> _Run:
        try:
            return self._sessions[session_id]
        except KeyError:
            raise UnknownSessionError(f"No training session '{session_id}'") from None

    def _save(self, run: _Run) -> None:
        """Only runs where the user played; called once, when the session becomes done."""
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
