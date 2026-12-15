from fastapi.testclient import TestClient

from chess_analyzer.api.app import app


client = TestClient(app)
START = {"opening_id": "french", "line_id": "winawer", "color": "black", "depth": 3}


def test_openings_show_counts_instead_of_revealing_the_moves():
    response = client.get("/api/openings")
    assert response.status_code == 200
    french = next(item for item in response.json() if item["id"] == "french")
    assert {"id": "winawer", "name": "Winawer Variation", "moves": 6} in french["lines"]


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


def test_unknown_session_returns_not_found():
    response = client.post("/api/training/missing/move", json={"move": "e2e4"})
    assert response.status_code == 404
