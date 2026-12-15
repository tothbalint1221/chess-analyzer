import pytest

from chess_analyzer.domain import Line, Opening, UnknownLineError

ADVANCE = Line("advance", "Advance Variation", ("e2e4", "e7e6", "d2d4", "d7d5", "e4e5"))
EXCHANGE = Line("exchange", "Exchange Variation", ("e2e4", "e7e6", "d2d4", "d7d5", "e4d5"))


def make_french() -> Opening:
    return Opening("french", "French Defense", (ADVANCE, EXCHANGE))


def test_opening_finds_line_by_id():
    assert make_french().line("exchange") == EXCHANGE


def test_opening_raises_for_unknown_line():
    with pytest.raises(UnknownLineError, match="winawer"):
        make_french().line("winawer")


def test_unknown_line_error_is_a_key_error():
    assert issubclass(UnknownLineError, KeyError)


def test_opening_turns_a_list_of_lines_into_a_tuple():
    opening = Opening("french", "French Defense", [ADVANCE])

    assert opening.lines == (ADVANCE,)


def test_opening_needs_lines():
    with pytest.raises(ValueError, match="no lines"):
        Opening("french", "French Defense", ())


def test_opening_needs_id():
    with pytest.raises(ValueError, match="id"):
        Opening("", "French Defense", (ADVANCE,))


def test_opening_rejects_duplicate_line_ids():
    with pytest.raises(ValueError, match="same id"):
        Opening("french", "French Defense", (ADVANCE, ADVANCE))
