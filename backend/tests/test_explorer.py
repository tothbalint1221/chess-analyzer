import httpx
import pytest
from fastapi.testclient import TestClient

from chess_analyzer.api.app import app
from chess_analyzer.explorer import RATE_LIMITED, ExplorerUnavailableError
from chess_analyzer.explorer.lichess_masters import LichessMastersExplorer

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
ANSWER = {
    "white": 10, "draws": 20, "black": 5,
    "moves": [
        {"uci": "d2d4", "san": "d4", "white": 3, "draws": 8, "black": 1},
        {"uci": "e2e4", "san": "e4", "white": 7, "draws": 12, "black": 4},
    ],
    "opening": None,
}


def test_lichess_masters_sorts_caches_and_pauses_after_429():
    calls = []
    status = [200]

    def lichess(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(status[0], json=ANSWER)

    now = [0.0]
    explorer = LichessMastersExplorer("secret", httpx.Client(transport=httpx.MockTransport(lichess)), lambda: now[0])

    position = explorer.position(START)
    assert [move.san for move in position.moves] == ["e4", "d4"]
    assert position.moves[0].games == 23 and position.total == 35
    assert calls[0].headers["Authorization"] == "Bearer secret"

    explorer.position(START.replace(" 0 1", " 5 9"))  # same position, other move counters: from the cache
    assert len(calls) == 1

    status[0] = 429
    other = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    for _ in range(2):
        with pytest.raises(ExplorerUnavailableError) as error:
            explorer.position(other)
        assert error.value.reason == RATE_LIMITED
    assert len(calls) == 2  # the second try waited instead of asking again

    now[0] += 61
    status[0] = 200
    assert explorer.position(other).moves
    assert len(calls) == 3


def test_masters_endpoint_without_token_and_with_bad_fen():
    client = TestClient(app)
    response = client.get("/api/explorer/masters", params={"fen": START})
    assert response.status_code == 503 and response.json()["reason"] == "no_token"
    assert client.get("/api/explorer/masters", params={"fen": "nope"}).status_code == 400
