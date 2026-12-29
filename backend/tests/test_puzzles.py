import json

import chess
import pytest
from fastapi.testclient import TestClient

from chess_analyzer.api.app import app
from chess_analyzer.domain import Puzzle
from chess_analyzer.facade import create_game_api
from chess_analyzer.puzzles.import_dump import pick
from chess_analyzer.puzzles.lichess_puzzles import difficulty, puzzle_from_api
from chess_analyzer.services import PuzzleService, UnknownPuzzleError
from chess_analyzer.storage import InMemoryProfileStore, JsonFileProfileStore

FEN = "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24"


def puzzle(puzzle_id: str, rating: int, *themes: str) -> Puzzle:
    return Puzzle(puzzle_id, FEN, ("f2g3", "e6e7"), rating, themes, rating_deviation=75, popularity=95, plays=900)


class NoLichess:
    def __init__(self, puzzles: list[Puzzle] = ()) -> None:
        self.puzzles = list(puzzles)
        self.asked = 0

    def batch(self, rating_min: int, rating_max: int, themes: list[str]) -> list[Puzzle]:
        self.asked += 1
        return self.puzzles


def test_rating_moves_on_the_first_clean_try_and_a_clean_solve_clears_failed():
    store = InMemoryProfileStore()
    store.add_puzzles([puzzle("easy", 900, "fork"), puzzle("hard", 1900, "pin")])
    service = PuzzleService(store, NoLichess())

    lost = service.attempt("easy", solved=False, seconds=12, hinted=False)
    assert lost.rating_before == 1500 and lost.delta < -100  # a big early drop, as on Lichess
    assert service.next("failed", 0, 4000, []).id == "easy"
    assert service.next("all", 0, 4000, []).id == "hard"  # one already tried is not offered again

    again = service.attempt("easy", solved=True, seconds=5, hinted=False)
    assert again.delta == 0  # only the first try is rated
    with pytest.raises(UnknownPuzzleError):
        service.next("failed", 0, 4000, [])  # solved cleanly: no longer failed

    hinted = service.attempt("hard", solved=True, seconds=30, hinted=True)
    assert hinted.delta == 0  # a hint neither takes points nor gives them
    assert service.next("failed", 0, 4000, ["pin"]).id == "hard"  # but the puzzle is there to practise

    themes = {theme.key: theme for theme in service.themes()}
    assert (themes["fork"].count, themes["fork"].attempts, themes["fork"].solved) == (1, 2, 1)
    assert [item.puzzle_id for item in service.attempts(2, None)] == ["hard", "easy"]


def test_lichess_fills_in_when_the_catalog_runs_dry_and_the_puzzles_are_kept(tmp_path):
    store = JsonFileProfileStore(tmp_path / "profile.json")
    lichess = NoLichess([puzzle("api1", 1050, "skewer")])
    service = PuzzleService(store, lichess)

    assert service.next("all", 1000, 1100, ["skewer"]).id == "api1"
    service.attempt("api1", solved=True, seconds=8, hinted=False)
    with pytest.raises(UnknownPuzzleError):
        service.next("all", 1000, 1100, ["skewer"])  # Lichess sent only one already tried
    assert lichess.asked == 2

    reopened = JsonFileProfileStore(tmp_path / "profile.json")  # puzzles, attempts and rating survive a restart
    assert reopened.puzzle("api1") is not None
    assert reopened.puzzle_rating().rating > 1500
    assert [item.puzzle_id for item in reopened.attempts(10, None)] == ["api1"]


def test_an_api_puzzle_starts_before_the_opponents_move(tmp_path, monkeypatch):
    item = {"game": {"pgn": "e4 e5 Nf3 Nc6 Bc4 Nd4"},
            "puzzle": {"id": "x1", "rating": 1100, "plays": 10, "solution": ["f3e5", "d8g5"], "themes": ["fork"]}}
    found = puzzle_from_api(item)
    assert found.history == ("e2e4", "e7e5", "g1f3", "b8c6", "f1c4")
    board = chess.Board(found.fen)
    assert board.turn == chess.BLACK and found.moves == ("c6d4", "f3e5", "d8g5")
    assert difficulty(500, 1100) == "easiest" and difficulty(1300, 1700) == "normal"

    profile = tmp_path / "profile.json"
    JsonFileProfileStore(profile).add_puzzles([found])
    reopened = JsonFileProfileStore(profile)
    assert reopened.puzzle(found.id) == found
    game = create_game_api(store=reopened)
    monkeypatch.setattr(app.state, "game", game)
    try:
        client = TestClient(app)
        response = client.post("/api/puzzles/next", json={}).json()
        assert response == client.get("/api/puzzles/x1").json()
        assert response["history_moves"] == list(found.history)
        replay = chess.Board()
        for move in response["history_moves"]:
            replay.push_uci(move)
        assert replay.fen() == response["fen"]
        replay.push_uci(response["moves"][0])
        assert replay.peek().uci() == "c6d4"
    finally:
        game.close()


def test_legacy_catalog_has_no_invented_history(tmp_path):
    (tmp_path / "profile-puzzles.json").write_text(json.dumps({"puzzles": [
        {"id": "legacy", "fen": FEN, "moves": ["f2g3", "e6e7"], "themes": [], "rating": 900}
    ]}), encoding="utf-8")
    assert JsonFileProfileStore(tmp_path / "profile.json").puzzle("legacy").history == ()


def test_the_pick_shares_out_rating_bands_and_keeps_rare_themes():
    puzzles = [puzzle(f"p{index}", 400 + index % 25 * 100, "fork") for index in range(5000)]  # 25 bands, as the dump
    puzzles += [puzzle(f"rare{index}", 1500, "underPromotion") for index in range(3)]
    chosen = pick(puzzles, count=500, theme_minimum=3)
    assert len(chosen) == 500
    assert {item.id for item in chosen} >= {"rare0", "rare1", "rare2"}
    bands = {}
    for item in chosen:
        bands[item.rating // 100] = bands.get(item.rating // 100, 0) + 1
    assert max(bands.values()) - min(bands.values()) <= 52  # about even
    assert pick(puzzles, count=500, theme_minimum=3) == chosen  # the same on every run


def test_an_unknown_puzzle_is_404_and_a_bad_range_is_refused():
    client = TestClient(app)
    assert client.get("/api/puzzles/nope").status_code == 404
    assert client.post("/api/puzzles/next", json={"rating_min": 1200, "rating_max": 800}).status_code == 400
    assert client.get("/api/puzzles/themes").json()["rating"] == 1500
