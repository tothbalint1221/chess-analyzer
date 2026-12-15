from dataclasses import dataclass
from uuid import uuid4

from chess_analyzer.domain import MoveResult
from chess_analyzer.domain.training_session import TrainingSession
from chess_analyzer.openings import OpeningRepository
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


class TrainingService:
    """Runs opening training sessions: checks the user's moves and plays the bot's answers.
    Sessions live in memory for now."""

    def __init__(self, repository: OpeningRepository, provider: MoveProvider) -> None:
        self._repository = repository
        self._provider = provider
        self._sessions: dict[str, TrainingSession] = {}

    def start(self, opening_id: str, line_id: str, color: str, depth: int, start_ply: int = 0) -> TrainingStart:
        line = self._repository.get(opening_id).line(line_id)
        session = TrainingSession(line, color, depth, start_ply)
        bot_move = self._play_bot_move(session)
        session_id = uuid4().hex
        self._sessions[session_id] = session
        return TrainingStart(session_id, session.fen, bot_move, session.done)

    def move(self, session_id: str, move: str) -> MoveResult:
        session = self._session(session_id)
        expected = session.expected_move
        if expected is None:
            raise ValueError(f"Training session '{session_id}' is already done")
        if move != expected:
            return MoveResult(correct=False, expected=expected, bot_move=None, fen=session.fen, done=False)
        session.play(move)
        bot_move = self._play_bot_move(session)
        return MoveResult(correct=True, expected=expected, bot_move=bot_move, fen=session.fen, done=session.done)

    def hint(self, session_id: str) -> str | None:
        """The next book move the user should play, or None when the line is done."""
        return self._session(session_id).expected_move

    def _session(self, session_id: str) -> TrainingSession:
        try:
            return self._sessions[session_id]
        except KeyError:
            raise UnknownSessionError(f"No training session '{session_id}'") from None

    def _play_bot_move(self, session: TrainingSession) -> str | None:
        if session.done or not session.bot_turn:
            return None
        bot_move = self._provider.next_move(session.line, session.moves)
        if bot_move is not None:
            session.play(bot_move)
        return bot_move
