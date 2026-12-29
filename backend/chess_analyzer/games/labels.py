"""Move labels from engine scores. Each label style is a LabelRules subclass, in the spirit of chess.com
and Lichess; they do not promise the same labels as those sites. A new style is a new subclass in LABEL_RULES."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from functools import cached_property

import chess

from chess_analyzer.domain.review import Score
from chess_analyzer.games.accuracy import mover_expectations
from chess_analyzer.games.material import is_sacrifice

ERRORS = ("inaccuracy", "mistake", "miss", "blunder")


@dataclass(frozen=True)
class MoveContext:
    """Everything the rules may look at when they label one move."""

    board: chess.Board
    """The position before the move."""
    move: chess.Move
    before: Score
    after: Score
    best: str | None = None
    """The engine's first choice, in UCI."""
    second: Score | None = None
    """The engine's second line, if any."""
    book: bool = False
    opponent_erred: bool = False

    @cached_property
    def _expectations(self) -> tuple[float, float]:
        return mover_expectations(self.before, self.after, self.board.turn)

    @property
    def could(self) -> float:
        """The mover's expected points (0..1) with best play."""
        return self._expectations[0]

    @property
    def got(self) -> float:
        """The mover's expected points after the move played."""
        return self._expectations[1]

    @property
    def loss(self) -> float:
        """Expected points lost (0 = nothing, 1 = a won game thrown into a lost one)."""
        return max(0.0, self.could - self.got)

    @property
    def is_best(self) -> bool:
        return self.move.uci() == self.best

    @property
    def second_got(self) -> float | None:
        """The mover's expected points with the engine's second choice."""
        return None if self.second is None else mover_expectations(self.before, self.second, self.board.turn)[1]


class LabelRules(ABC):
    """One style of labelling moves."""

    name: str

    def label(self, played: MoveContext) -> str:
        return "book" if played.book else self._judge(played)

    @abstractmethod
    def _judge(self, played: MoveContext) -> str:
        """The label of a move that is not from the opening book."""


class ChessComRules(LabelRules):
    name = "chesscom"

    LIMITS = (("excellent", 0.02), ("good", 0.05), ("inaccuracy", 0.10), ("mistake", 0.20))
    """The largest loss for each label; above the last one it is a blunder."""
    AS_GOOD_AS_BEST = 0.005
    GREAT_GAP = 0.15
    """A best move that is not a capture is great when the engine's second choice would lose this much more."""
    MISS_FROM = 0.65
    """After an opponent error, letting a position this good slip by 0.10 or more is a miss."""

    def _judge(self, played: MoveContext) -> str:
        if played.is_best or played.loss < self.AS_GOOD_AS_BEST:
            if self._is_brilliant(played):
                return "brilliant"
            return "great" if self._is_great(played) else "best"
        if self._is_miss(played):
            return "miss"
        return next((name for name, limit in self.LIMITS if played.loss <= limit), "blunder")

    def _is_brilliant(self, played: MoveContext) -> bool:
        # No loss limit for the engine's first choice: before is already this move's score, so a drop
        # to after only shows that two separate searches differ a little.
        return played.got >= 0.5 and played.could < 0.95 and is_sacrifice(played.board, played.move)

    def _is_great(self, played: MoveContext) -> bool:
        # Captures are left out: taking back or grabbing material is rarely the hard-to-find move.
        if not played.is_best or played.second_got is None or played.board.is_capture(played.move):
            return False
        only_good_move = played.could - played.second_got >= self.GREAT_GAP
        return only_good_move and 0.3 <= played.got <= 0.97 and played.board.legal_moves.count() > 1

    def _is_miss(self, played: MoveContext) -> bool:
        return (played.opponent_erred and played.could >= self.MISS_FROM
                and played.loss >= 0.10 and played.got >= 0.35)


class LichessRules(LabelRules):
    name = "lichess"

    LIMITS = (("blunder", 0.15), ("mistake", 0.10), ("inaccuracy", 0.05))
    """The smallest loss for each label: Lichess's 0.3, 0.2 and 0.1 winning-chance drops, on the 0..1 scale."""

    def _judge(self, played: MoveContext) -> str:
        no_error = "best" if played.is_best else "good"
        return next((name for name, limit in self.LIMITS if played.loss >= limit), no_error)


LABEL_RULES: dict[str, LabelRules] = {rules.name: rules for rules in (ChessComRules(), LichessRules())}
