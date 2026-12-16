from fastapi.testclient import TestClient

from chess_analyzer.api.app import app

FRENCH = ["e2e4", "e7e6", "d2d4", "d7d5"]
ADVANCE = FRENCH + ["e4e5"]
EXCHANGE = FRENCH + ["e4d5"]


def test_a_saved_repertoire_is_a_favorite_opening_that_can_be_trained_and_deleted():
    client = TestClient(app)

    created = client.post("/api/repertoires", json={"name": " My French ", "lines": [FRENCH, ADVANCE, EXCHANGE, ADVANCE]})
    assert created.status_code == 201
    repertoire = created.json()
    # The start of a longer line and the repeated line are merged into the tree's leaves.
    assert (repertoire["name"], repertoire["lines"]) == ("My French", [ADVANCE, EXCHANGE])
    assert f"opening:{repertoire['id']}" in client.get("/api/profile").json()["favorites"]

    opening = client.get(f"/api/openings/{repertoire['id']}").json()
    assert opening["custom"] is True
    assert [line["name"] for line in opening["lines"]] == ["Advance Variation", "Exchange Variation"]
    started = client.post("/api/training", json={
        "opening_id": repertoire["id"], "line_id": opening["lines"][0]["id"], "color": "black", "depth": 5,
    })
    assert started.json()["bot_move"] == "e2e4"

    renamed = client.put(f"/api/repertoires/{repertoire['id']}", json={"name": "French", "lines": [ADVANCE]})
    assert renamed.json()["id"] == repertoire["id"]
    assert client.delete(f"/api/repertoires/{repertoire['id']}").status_code == 204
    assert client.get(f"/api/openings/{repertoire['id']}").status_code == 404
    assert f"opening:{repertoire['id']}" not in client.get("/api/profile").json()["favorites"]


def test_an_illegal_move_or_an_empty_name_is_refused():
    client = TestClient(app)

    illegal = client.post("/api/repertoires", json={"name": "Bad", "lines": [["e2e4", "e2e4"]]})
    nameless = client.post("/api/repertoires", json={"name": "  ", "lines": [FRENCH]})

    assert illegal.status_code == 422
    assert "ply 2" in illegal.json()["detail"]
    assert nameless.status_code == 422
    assert client.get("/api/repertoires").json() == []
