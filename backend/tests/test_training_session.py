import pytest

from chess_analyzer.domain import Line
from chess_analyzer.domain.training_session import TrainingSession


FRENCH = Line("french", "French Defense", ("e2e4", "e7e6", "d2d4"))


def test_black_trains_after_bot_and_no_reply_is_played_at_depth_limit():
    session = TrainingSession(FRENCH, "black", depth=2)
    assert session.bot_turn
    session.play("e2e4")
    assert not session.bot_turn
    assert session.expected_move == "e7e6"
    session.play("e7e6")
    assert session.done
    assert not session.bot_turn
    assert session.expected_move is None
    with pytest.raises(ValueError):
        session.play("d2d4")


def test_wrong_move_preserves_position_and_short_line_ends_before_depth():
    session = TrainingSession(FRENCH, "white", depth=20)
    session.play("e2e4")
    position = session.fen
    with pytest.raises(ValueError):
        session.play("c7c5")
    assert session.fen == position
    assert session.moves == ("e2e4",)
    session.play("e7e6")
    session.play("d2d4")
    assert session.done
