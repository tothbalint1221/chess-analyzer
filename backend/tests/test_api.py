from fastapi.testclient import TestClient

from chess_analyzer.api.app import app
from chess_analyzer.openings.lichess_tsv_repository import line_id


client = TestClient(app)
WINAWER = line_id(("e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "f8b4"))
START = {"opening_id": "french-defense", "line_id": WINAWER, "color": "black", "depth": 3}


def test_openings_list_is_light_and_detail_has_the_moves():
    french = next(item for item in client.get("/api/openings").json() if item["id"] == "french-defense")
    winawer = next(line for line in french["lines"] if line["id"] == WINAWER)
    assert winawer == {
        "id": WINAWER, "name": "Winawer Variation", "variation": "Winawer Variation",
        "moves": 6, "pgn": "1. e4 e6 2. d4 d5 3. Nc3 Bb4",
    }

    detail = client.get("/api/openings/french-defense").json()
    line = next(line for line in detail["lines"] if line["id"] == WINAWER)
    assert line["uci"] == ["e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "f8b4"]
    assert line["variation_ply"] >= 6
    assert client.get("/api/openings/nope").status_code == 404


def test_training_allows_retry_and_stops_after_bot_reply():
    start = client.post("/api/training", json=START).json()
    assert start["bot_move"] == "e2e4" and not start["done"]
    session = f"/api/training/{start['session_id']}"
    assert client.get(f"{session}/hint").json() == {"move": "e7e6"}
    path = f"{session}/move"
    assert client.post(path, json={"move": "c7c5"}).json() == {
        "correct": False,
        "expected": "e7e6",
        "bot_move": None,
        "fen": start["fen"],
        "done": False,
    }
    result = client.post(path, json={"move": "e7e6"}).json()
    assert result["correct"] and result["done"]
    assert result["bot_move"] == "d2d4"
    assert result["fen"] != start["fen"]
    assert client.get(f"{session}/hint").json() == {"move": None}
    assert client.post(path, json={"move": "d7d5"}).status_code == 400


def test_training_can_start_from_a_branch():
    start = client.post("/api/training", json={**START, "color": "white", "depth": 6, "start_ply": 4}).json()

    assert start["bot_move"] is None
    assert start["fen"].startswith("rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/")
    assert client.get(f"/api/training/{start['session_id']}/hint").json() == {"move": "b1c3"}
    assert client.post("/api/training", json={**START, "start_ply": 3}).status_code == 400


def test_unknown_session_returns_not_found():
    response = client.post("/api/training/missing/move", json={"move": "e2e4"})
    assert response.status_code == 404
