from dataclasses import dataclass


@dataclass(frozen=True)
class MoveResult:
    """What happened after the user's move. Same fields as the
    POST /api/training/{session_id}/move response."""

    correct: bool
    expected: str
    bot_move: str | None
    fen: str
    done: bool
