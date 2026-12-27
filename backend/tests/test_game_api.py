from unittest.mock import Mock

import pytest

from chess_analyzer.facade import create_game_api


def test_game_api_trains_a_line_longer_than_twenty_moves():
    api = create_game_api()
    assert len(api.openings()) > 100

    line = max((line for line in api.opening("ruy-lopez").lines), key=lambda line: line.move_count)
    assert line.move_count > 20

    start = api.start_training("ruy-lopez", line.id, "white", line.move_count)
    result = None
    for index in range(0, line.move_count, 2):
        result = api.play_move(start.session_id, line.moves[index])
        assert result.correct
    assert result.done


def test_a_failed_build_closes_the_store_it_opened(monkeypatch):
    from chess_analyzer.facade import factory
    from chess_analyzer.storage import InMemoryProfileStore

    closed = []

    class Store(InMemoryProfileStore):
        def close(self) -> None:
            closed.append("store")

    def broken_explorer():
        raise RuntimeError("explorer failed")

    monkeypatch.setattr(factory, "create_profile_store", Store)
    monkeypatch.setattr(factory, "create_masters_explorer", broken_explorer)

    with pytest.raises(RuntimeError, match="explorer failed"):
        factory.create_game_api()
    assert closed == ["store"]


def test_close_frees_every_part_even_when_one_fails():
    from chess_analyzer.analysis import NoEngine
    from chess_analyzer.storage import InMemoryProfileStore

    closed = []

    class Store(InMemoryProfileStore):
        def close(self) -> None:
            closed.append("store")

    class BrokenEngine(NoEngine):
        def close(self) -> None:
            raise RuntimeError("engine stuck")

    api = create_game_api(store=Store(), engine=BrokenEngine())

    with pytest.raises(RuntimeError, match="engine stuck"):
        api.close()
    assert closed == ["store"]


def test_second_source_failure_closes_first_source(monkeypatch):
    from chess_analyzer.facade import factory

    source = Mock()
    monkeypatch.setattr(factory, "ChessComSource", lambda: source)
    monkeypatch.setattr(factory, "LichessSource", Mock(side_effect=RuntimeError("source failed")))
    with pytest.raises(RuntimeError, match="source failed"):
        create_game_api()
    source.close.assert_called_once_with()


@pytest.mark.parametrize("failure", ["ReviewService", "GameApi"])
@pytest.mark.parametrize("supplied", [False, True])
def test_review_engine_ownership_on_startup_failure(monkeypatch, failure, supplied):
    from chess_analyzer.analysis import NoEngine
    from chess_analyzer.facade import factory

    engine = NoEngine()
    close = Mock()
    monkeypatch.setattr(engine, "close", close)
    monkeypatch.setattr(factory, "create_engine", lambda: engine)
    monkeypatch.setattr(factory, failure, Mock(side_effect=RuntimeError("startup failed")))
    with pytest.raises(RuntimeError, match="startup failed"):
        create_game_api(engine=NoEngine(), review_engine=engine if supplied else None, sources={})
    if supplied and failure == "ReviewService":
        close.assert_not_called()
    else:
        close.assert_called_once_with()
