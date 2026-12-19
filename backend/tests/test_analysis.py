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


def test_pgn_loads_with_side_lines_comments_and_fen():
    pgn = """[Event "Lesson"]
[Site "?"]

1. e4 {King's pawn} e5 (1... c5 2. Nf3 (2. c3 d5) d6) 2. Nf3 *

[Event "Second"]

1. d4 *
"""
    tree = client.post("/api/analysis/pgn", json={"text": pgn}).json()
    assert [move["san"] for move in tree["moves"]] == ["e4", "e5", "Nf3"]
    assert tree["moves"][0]["comment"] == "King's pawn" and tree["has_more"]
    assert tree["headers"] == {"Event": "Lesson", "Result": "*"}
    [sicilian] = tree["moves"][1]["variations"]
    assert [move["san"] for move in sicilian] == ["c5", "Nf3", "d6"]
    assert [move["san"] for move in sicilian[1]["variations"][0]] == ["c3", "d5"]

    fen = "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"
    assert client.post("/api/analysis/pgn", json={"text": fen}).json()["start_fen"] == fen
    bad = client.post("/api/analysis/pgn", json={"text": "1. e4 e5 2. Ke3 *"})
    assert bad.status_code == 422 and "Ke3" in bad.json()["detail"]
