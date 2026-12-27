import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

import chess_analyzer.api.app as api
from chess_analyzer.domain import Puzzle
from chess_analyzer.facade import create_game_api
from chess_analyzer.services import PuzzleService, WoodpeckerConflictError, WoodpeckerService
from chess_analyzer.storage import InMemoryProfileStore, JsonFileProfileStore
from chess_analyzer.woodpecker import HalvingSchedule, JsonSetSource, load_set

FEN = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"
START = datetime(2027, 1, 1, tzinfo=timezone.utc)


class Clock:
    def __init__(self) -> None:
        self.now = START

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


def selection(tmp_path, *items: tuple[str, str]):
    """A small selection file: (source, source_id) pairs, all easy."""
    path = tmp_path / "woodpecker.json"
    path.write_text(json.dumps([
        {"level": "easy", "source": source, "source_id": source_id, "fen": FEN, "solution": ["a1a8"],
         "themes": ["mateIn1", "backRankMate"], "rating": 700 if source == "lichess" else None}
        for source, source_id in items
    ]), encoding="utf-8")
    return JsonSetSource(path, "wp", 1, "Test set")


def solve(service: WoodpeckerService, clock: Clock, count: int, minutes: float = 1) -> None:
    for _ in range(count):
        state = service.current()
        clock.advance(minutes=minutes)
        service.record(state.run.id, state.progress.cycle.number, state.next_puzzle.id, True, False, 30)


def test_cycles_keep_the_reached_puzzles_halve_the_days_and_end_after_a_one_day_cycle(tmp_path):
    store, clock = InMemoryProfileStore(), Clock()
    load_set(store, selection(tmp_path, *[("polgar", str(n)) for n in range(1, 5)]))
    service = WoodpeckerService(store, store, HalvingSchedule(first_days=4), clock)

    state = service.start("wp")
    assert (state.status, state.progress.total, state.daily_target) == ("solving", 4, 1)
    assert state.next_puzzle.id == "polgar-1" and state.next_puzzle.opponent_first is False
    with pytest.raises(WoodpeckerConflictError):  # the order is fixed
        service.record(state.run.id, 1, "polgar-3", True, False, 10)
    with pytest.raises(WoodpeckerConflictError):
        service.start("wp")

    solve(service, clock, 2)
    run_id = state.run.id
    assert service.record(run_id, 1, "polgar-2", True, False, 30)[0] is True  # resent: not counted twice

    clock.advance(days=4)  # deadline: only two reached, they make the next cycle
    state = service.current()
    assert (state.status, state.progress.done, state.progress.cycle.actual_days()) == ("resting", 2, 4)
    state = service.next_cycle()
    assert (state.progress.cycle.number, state.progress.cycle.planned_days, state.progress.total) == (2, 2, 2)

    solve(service, clock, 2)  # the whole cycle within one day: the run is over
    state = service.current()
    assert (state.status, state.run.end_reason) == ("finished", "completed")
    stats = service.stats(run_id)
    assert [(item.progress.done, item.actual_days, item.accuracy) for item in stats] == [(2, 4, 1.0), (2, 1, 1.0)]

    service.start("wp")  # a new run after the end; a cycle with no result ends it
    clock.advance(days=5)
    assert service.current().run.end_reason == "empty_cycle"


def test_loading_a_set_twice_keeps_catalog_puzzles_and_woodpecker_puzzles_stay_out_of_custom(tmp_path):
    store = JsonFileProfileStore(tmp_path / "profile.json")
    lichess = Puzzle("L1", "8/8/8/8/8/8/8/8 b - - 0 1", ("e7e5", "d2d4"), 900, ("fork",))
    store.add_puzzles([lichess])
    source = selection(tmp_path, ("lichess", "L1"), ("polgar", "7"), ("famous", "Morphy1858"))

    assert load_set(store, source) == (2, True)
    assert load_set(store, source) == (0, False)
    reloaded = JsonFileProfileStore(tmp_path / "profile.json")
    assert reloaded.puzzle("L1") == lichess  # the catalog's own format is kept
    assert [entry.puzzle_id for entry in reloaded.woodpecker_set("wp", 1).entries] == ["L1", "polgar-7", "famous-Morphy1858"]
    assert reloaded.find_puzzle(0, 4000, [], failed=False).id == "L1"  # Polgár and famous games are Woodpecker only
    assert set(reloaded.theme_counts()) == {"fork"}
    with pytest.raises(ValueError):
        PuzzleService(reloaded).attempt("polgar-7", solved=True, seconds=5, hinted=False)


def test_the_api_runs_a_cycle(tmp_path, monkeypatch):
    store = InMemoryProfileStore()
    load_set(store, selection(tmp_path, ("polgar", "1"), ("polgar", "2")))
    monkeypatch.setattr(api.app.state, "game", create_game_api(store=store))
    client = TestClient(api.app)

    assert client.get("/api/woodpecker/runs/current").json()["status"] == "none"
    assert client.get("/api/woodpecker/sets").json() == [
        {"id": "wp", "version": 1, "title": "Test set", "size": 2, "levels": {"easy": 2, "medium": 0, "hard": 0}}]
    state = client.post("/api/woodpecker/runs", json={"set_id": "wp"}).json()
    assert client.post("/api/woodpecker/runs", json={"set_id": "wp"}).status_code == 409
    assert state["next_puzzle"]["opponent_first"] is False and state["cycle"]["planned_days"] == 28

    result = {"run_id": state["run"]["id"], "cycle": 1, "puzzle_id": "polgar-1", "solved": False, "seconds": 9}
    first = client.post("/api/woodpecker/runs/current/results", json=result).json()
    assert (first["duplicate"], first["cycle"]["done"], first["next_puzzle"]["id"]) == (False, 1, "polgar-2")
    assert client.post("/api/woodpecker/runs/current/results", json=result).json()["duplicate"] is True
    assert client.post("/api/woodpecker/runs/current/results", json={**result, "run_id": 999}).status_code == 409
    assert client.post("/api/woodpecker/runs/current/cycles", json={}).status_code == 409  # still solving

    stats = client.get(f"/api/woodpecker/runs/{state['run']['id']}/stats").json()["cycles"]
    assert (stats[0]["done"], stats[0]["solved"], stats[0]["accuracy"]) == (1, 0, 0.0)
    assert client.get("/api/woodpecker/runs/999/stats").status_code == 404
