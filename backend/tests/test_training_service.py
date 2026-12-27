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


class _FailingStore(InMemoryProfileStore):
    """Fails the first save, like a database connection that just dropped."""

    def __init__(self) -> None:
        super().__init__()
        self.failures = 1

    def add_result(self, result):
        if self.failures:
            self.failures -= 1
            raise ConnectionError("database unavailable")
        super().add_result(result)


def test_a_failed_save_keeps_the_run_and_sending_the_last_move_again_saves_it_once():
    store = _FailingStore()
    service = TrainingService(JsonOpeningRepository(), BookBot(), store)
    start = service.start("french", "winawer", "white", 2)

    with pytest.raises(ConnectionError):
        service.move(start.session_id, "e2e4")
    retried = service.move(start.session_id, "e2e4")

    assert retried.done and retried.bot_move == "e7e6"
    assert len(store.results()) == 1
    with pytest.raises(ValueError, match="already done"):
        service.move(start.session_id, "e2e4")


def test_idle_sessions_are_dropped_when_a_new_one_starts():
    now = [0.0]
    service = TrainingService(JsonOpeningRepository(), BookBot(), clock=lambda: now[0])
    idle = service.start("french", "winawer", "white", 6)
    busy = service.start("french", "winawer", "white", 6)
    now[0] = 60 * 60
    service.hint(busy.session_id)
    now[0] = 2 * 60 * 60 + 1

    service.start("french", "winawer", "white", 6)

    assert idle.session_id not in service._sessions and busy.session_id in service._sessions
    assert service.hint(idle.session_id) is None
