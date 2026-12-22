import json
from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from chess_analyzer.api.app import app
from chess_analyzer.games import ChessComSource, GameFilter, LichessSource, UnknownPlayerError, read_games
from chess_analyzer.games.pgn import build_game
from chess_analyzer.domain import GameReview, Repertoire, TrainingResult
from chess_analyzer.storage import InMemoryProfileStore, JsonFileProfileStore
from chess_analyzer.storage.copy_profile import copy_profile

FRENCH = """[Event "Club"]
[Date "2026.11.02"]
[White "Anna"]
[Black "Bela"]
[Result "1-0"]
[WhiteElo "1500"]

1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5 1-0
"""
SCHOLAR = """[White "Bela"]
[Black "Anna"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
"""
ILLEGAL = """[White "X"]
[Black "Y"]

1. e4 e5 2. Ke3 *
"""
NOW = datetime(2026, 12, 19, tzinfo=timezone.utc)


def test_pgn_import_names_openings_skips_bad_games_and_repeats():
    client = TestClient(app)
    body = {"source": "pgn", "pgn": FRENCH + "\n" + ILLEGAL + "\n" + SCHOLAR, "limit": None}

    first = client.post("/api/games/import", json=body).json()
    again = client.post("/api/games/import", json=body).json()

    assert (first["imported"], first["skipped"]) == (2, 0)
    assert (again["imported"], again["skipped"]) == (0, 2)
    french = next(game for game in first["games"] if game["white"] == "Anna")
    assert french["opening"].startswith("French Defense") and french["white_elo"] == 1500
    assert french["plies"] == 8 and french["result"] == "1-0" and french["review"] is None

    listed = client.get("/api/games").json()
    assert listed["total"] >= 2
    detail = client.get(f"/api/games/{french['id']}").json()
    assert detail["moves"][:2] == ["e2e4", "e7e6"] and "Nc3" in detail["pgn"]
    assert client.get("/api/games/pgn-nope").status_code == 404
    assert client.post("/api/games/import", json={"source": "pgn", "pgn": ILLEGAL}).status_code == 422
    assert client.post("/api/games/import", json={"source": "chesscom", "username": "a b"}).status_code == 422


def test_sites_are_read_newest_first_with_filters():
    def chesscom(request: httpx.Request) -> httpx.Response:
        if "nobody" in request.url.path:
            return httpx.Response(404)
        if request.url.path.endswith("/archives"):
            return httpx.Response(200, json={"archives": ["https://api.chess.com/m/10", "https://api.chess.com/m/11"]})
        month = int(request.url.path.rsplit("/", 1)[-1])
        return httpx.Response(200, json={"games": [
            {"uuid": f"r{month}", "url": f"https://www.chess.com/game/live/{month}", "pgn": SCHOLAR,
             "time_class": "rapid", "rules": "chess", "end_time": month * 1000},
            {"uuid": f"b{month}", "pgn": SCHOLAR, "time_class": "blitz", "rules": "chess", "end_time": month * 1000},
        ]})

    site = ChessComSource(httpx.Client(transport=httpx.MockTransport(chesscom)))
    games = site.fetch("anna", {"rapid"}, 1, NOW)
    assert [game.id for game in games] == ["chesscom-r11"]
    assert games[0].user_color == "black" and games[0].time_class == "rapid"
    with pytest.raises(UnknownPlayerError):
        site.fetch("nobody", {"rapid"}, 10, NOW)

    lines = [{"id": "abc", "variant": "standard", "speed": "blitz", "createdAt": 1_700_000_000_000, "pgn": SCHOLAR},
             {"id": "zh", "variant": "crazyhouse", "speed": "blitz", "pgn": SCHOLAR}]
    lichess = LichessSource("token", httpx.Client(transport=httpx.MockTransport(
        lambda request: httpx.Response(200, text="\n".join(json.dumps(line) for line in lines)))))
    [game] = lichess.fetch("Bela", {"blitz"}, 10, NOW)
    assert game.id == "lichess-abc" and game.user_color == "white" and game.url == "https://lichess.org/abc"


def test_json_store_keeps_games_in_their_own_file(tmp_path):
    store = JsonFileProfileStore(tmp_path / "profile.json")
    game = build_game(read_games(FRENCH)[0], "pgn", "x", NOW)
    assert store.add_games([game, game]) == ["pgn-x"]

    again = JsonFileProfileStore(tmp_path / "profile.json")
    assert again.game("pgn-x") == game and again.game_count() == 1
    assert (tmp_path / "profile-games.json").exists()

    # Importing it again with clocks fills them in, and they survive a restart.
    timed = build_game(read_games(FRENCH.replace("1. e4 e6", "1. e4 { [%clk 0:03:00] } e6 { [%clk 0:02:59.5] }"))[0],
                       "pgn", "x", NOW)
    assert again.add_games([timed]) == []
    assert JsonFileProfileStore(tmp_path / "profile.json").game("pgn-x").clocks[:3] == (180.0, 179.5, None)


def test_copying_the_profile_adds_only_what_the_target_lacks(tmp_path):
    source = JsonFileProfileStore(tmp_path / "profile.json")
    game = build_game(read_games(SCHOLAR)[0], "pgn", "scholar", NOW)
    source.add_games([game])
    source.save_review(GameReview(game.id, "done", 12, "chesscom", (), (90.0, 80.0), NOW))
    source.add_favorite("opening:french-defense")
    source.save_repertoire(Repertoire("r1", "Mine", (("e2e4",),), NOW, NOW))
    source.add_result(TrainingResult("french-defense", "l1", "white", 0, 6, True, 1, 0, NOW))
    target = InMemoryProfileStore()
    target.save_review(GameReview(game.id, "queued", 20, "lichess", (), None, NOW))  # already there: kept

    assert copy_profile(source, target, dry_run=True)["games"] == 1 and target.game(game.id) is None
    first = copy_profile(source, target)
    assert first == {"settings": 0, "favorites": 1, "results": 1, "repertoires": 1, "games": 1, "reviews": 0}
    assert target.review(game.id).depth == 20 and target.repertoires()[0].name == "Mine"
    assert set(copy_profile(source, target).values()) == {0}  # a second run adds nothing


def test_opponent_and_color_filters_apply_before_the_limit():
    def chesscom(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/archives"):
            return httpx.Response(200, json={"archives": ["https://api.chess.com/m/1"]})
        return httpx.Response(200, json={"games": [
            {"uuid": f"g{n}", "pgn": SCHOLAR, "time_class": "rapid", "rules": "chess", "end_time": n} for n in range(3)]})

    site = ChessComSource(httpx.Client(transport=httpx.MockTransport(chesscom)))
    white, black = read_games(SCHOLAR)[0].headers["White"], read_games(SCHOLAR)[0].headers["Black"]
    assert len(site.fetch(black, {"rapid"}, 2, NOW, GameFilter(opponent=white.upper(), color="black"))) == 2
    assert site.fetch(black, {"rapid"}, 2, NOW, GameFilter(color="white")) == []
    assert site.fetch(black, {"rapid"}, 2, NOW, GameFilter(opponent="someone-else")) == []

    asked = {}

    def lichess(request: httpx.Request) -> httpx.Response:
        asked.update(request.url.params)
        return httpx.Response(200, text="")

    LichessSource(None, httpx.Client(transport=httpx.MockTransport(lichess))).fetch(
        "Bela", {"blitz"}, 10, NOW, GameFilter(opponent="Anna", color="white"))
    assert (asked["vs"], asked["color"], asked["max"]) == ("Anna", "white", "10")  # Lichess filters before max
