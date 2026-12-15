import pytest

from chess_analyzer.openings import JsonOpeningRepository
from chess_analyzer.services import TrainingService, UnknownSessionError
from chess_analyzer.training import BookBot


@pytest.fixture
def service():
    return TrainingService(JsonOpeningRepository(), BookBot())


def test_as_black_the_bot_starts_and_answers_correct_moves(service):
    start = service.start("french", "winawer", "black", 6)
    assert start.bot_move == "e2e4"

    result = service.move(start.session_id, "e7e6")

    assert result.correct and result.expected == "e7e6"
    assert result.bot_move == "d2d4"
    assert not result.done


def test_wrong_move_keeps_the_position(service):
    start = service.start("french", "winawer", "black", 6)

    result = service.move(start.session_id, "c7c5")

    assert not result.correct
    assert result.expected == "e7e6"
    assert result.bot_move is None
    assert result.fen == start.fen


def test_training_stops_at_the_chosen_depth(service):
    start = service.start("french", "winawer", "white", 2)
    assert start.bot_move is None

    result = service.move(start.session_id, "e2e4")

    assert result.bot_move == "e7e6"
    assert result.done


def test_unknown_session_raises(service):
    with pytest.raises(UnknownSessionError):
        service.move("nope", "e2e4")


def test_hint_gives_the_next_book_move_and_none_at_the_end(service):
    start = service.start("french", "winawer", "white", 2)
    assert service.hint(start.session_id) == "e2e4"

    service.move(start.session_id, "e2e4")

    assert service.hint(start.session_id) is None
