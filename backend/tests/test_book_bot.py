import pytest

from chess_analyzer.domain import Line
from chess_analyzer.training import BookBot


FRENCH = Line("french", "French Defense", ("e2e4", "e7e6", "d2d4", "d7d5"))


def test_bot_follows_line_and_stops_at_the_end():
    bot = BookBot()
    history = []
    for move in FRENCH.moves:
        assert bot.next_move(FRENCH, history) == move
        history.append(move)
    assert bot.next_move(FRENCH, history) is None


def test_bot_rejects_a_different_opening_even_when_move_count_matches():
    with pytest.raises(ValueError):
        BookBot().next_move(FRENCH, ["e2e4", "c7c5"])
