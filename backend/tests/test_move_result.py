from dataclasses import asdict, fields

import pytest

from chess_analyzer.domain import MoveResult


def test_move_result_has_the_api_contract_fields():
    assert [f.name for f in fields(MoveResult)] == ["correct", "expected", "bot_move", "fen", "done"]


def test_move_result_converts_to_contract_shape():
    result = MoveResult(correct=True, expected="e7e6", bot_move="d2d4", fen="some-fen", done=False)

    assert asdict(result) == {
        "correct": True,
        "expected": "e7e6",
        "bot_move": "d2d4",
        "fen": "some-fen",
        "done": False,
    }


def test_move_result_bot_move_can_be_none_when_line_is_done():
    result = MoveResult(correct=True, expected="e4e5", bot_move=None, fen="some-fen", done=True)

    assert result.bot_move is None


def test_move_result_cannot_be_changed():
    result = MoveResult(correct=False, expected="e7e6", bot_move=None, fen="some-fen", done=False)

    with pytest.raises(AttributeError):
        result.correct = True
