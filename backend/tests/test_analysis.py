from fastapi.testclient import TestClient

from chess_analyzer.analysis import OpeningRecognizer
from chess_analyzer.api.app import app
from chess_analyzer.openings import LichessTsvOpeningRepository

client = TestClient(app)
START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def test_recognizes_the_deepest_named_position_even_after_a_transposition():
    recognizer = OpeningRecognizer(LichessTsvOpeningRepository())

    # 1. d4 e6 2. e4 d5 reaches the French Defense position by another move order.
    found = recognizer.recognize(["d2d4", "e7e6", "e2e4", "d7d5"])
    assert (found.opening_id, found.line_name, found.ply) == ("french-defense", "French Defense", 4)
    assert recognizer.recognize([]) is None


def test_analysis_api_without_engine_still_names_the_opening():
    opening = client.post("/api/analysis/opening", json={"moves": ["e2e4", "e7e6"]}).json()["opening"]
    assert opening["opening_id"] == "french-defense"
    assert client.post("/api/analysis/opening", json={"moves": ["e2e5"]}).status_code == 400

    assert client.get("/api/analysis/engine").json() == {"available": False, "name": None}
    assert client.post("/api/analysis/evaluate", json={"fen": START}).status_code == 503
    assert client.post("/api/analysis/evaluate", json={"fen": START, "lines": 6}).status_code == 400
    assert client.post("/api/analysis/evaluate", json={"fen": "nonsense"}).status_code == 400
