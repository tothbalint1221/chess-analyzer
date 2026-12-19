import pytest

from chess_analyzer.openings import JsonOpeningRepository
from chess_analyzer.services import TrainingService, UnknownSessionError
from chess_analyzer.storage import InMemoryProfileStore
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


def test_finished_runs_release_boards_and_keep_their_final_responses():
    store = InMemoryProfileStore()
    service = TrainingService(JsonOpeningRepository(), BookBot(), store)
    active = service.start("french", "winawer", "white", 6)
    bot_only = service.start("french", "winawer", "black", 1)
    played = service.start("french", "winawer", "white", 2)
    assert service.move(played.session_id, "e2e4").done

    assert set(service._sessions) == {active.session_id}
    for session in (bot_only, played):
        assert service.hint(session.session_id) is None
        with pytest.raises(ValueError, match="already done"):
            service.move(session.session_id, "e2e4")
    assert len(store.results()) == 1
    with pytest.raises(UnknownSessionError):
        service.hint(active.session_id[:8] + played.session_id[8:])
