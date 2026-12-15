import pytest

from chess_analyzer.domain import Line


def test_line_keeps_moves_in_order():
    line = Line("advance", "Advance Variation", ("e2e4", "e7e6", "d2d4", "d7d5", "e4e5"))

    assert line.moves == ("e2e4", "e7e6", "d2d4", "d7d5", "e4e5")
    assert line.move_count == 5


def test_line_turns_a_list_into_a_tuple():
    line = Line("advance", "Advance Variation", ["e2e4", "e7e6"])

    assert line.moves == ("e2e4", "e7e6")


def test_line_accepts_promotion_move():
    line = Line("promo", "Promotion", ("e7e8q",))

    assert line.moves == ("e7e8q",)


def test_line_cannot_be_changed():
    line = Line("advance", "Advance Variation", ("e2e4",))

    with pytest.raises(AttributeError):
        line.name = "Other"


@pytest.mark.parametrize("bad_move", ["e4", "Nf3", "e2e9", "i2i4", "e2e4x", ""])
def test_line_rejects_non_uci_move(bad_move):
    with pytest.raises(ValueError, match="not UCI"):
        Line("bad", "Bad", ("e2e4", bad_move))


def test_line_needs_moves():
    with pytest.raises(ValueError, match="no moves"):
        Line("empty", "Empty", ())


def test_line_needs_id():
    with pytest.raises(ValueError, match="id"):
        Line("", "No id", ("e2e4",))
