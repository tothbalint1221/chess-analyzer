from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from chess_analyzer.api.app import app
from chess_analyzer.domain import TrainingResult, summarize
from chess_analyzer.openings.lichess_tsv_repository import line_id
from chess_analyzer.storage import JsonFileProfileStore

ADVANCE = line_id(("e2e4", "e7e6", "d2d4", "d7d5", "e4e5"))
START = datetime(2026, 12, 1, tzinfo=timezone.utc)


def run(minute: int, mistakes: int = 0, full: bool = True) -> TrainingResult:
    return TrainingResult("french-defense", ADVANCE, "white", 0, 5, full, mistakes, 0, START + timedelta(minutes=minute))


def test_five_clean_runs_in_a_row_earn_a_check_that_stays():
    runs = [run(0), run(1, mistakes=1)] + [run(2 + i, full=i % 2 == 0) for i in range(5)] + [run(9, mistakes=2)]

    [stats] = summarize(runs)

    assert (stats.attempts, stats.clean, stats.practice) == (8, 6, 2)
    assert (stats.streak, stats.best_streak, stats.checked) == (0, 5, True)


def test_json_profile_survives_a_restart(tmp_path):
    path = tmp_path / "profile.json"
    store = JsonFileProfileStore(path)
    store.save_settings({"theme": "dark"})
    store.add_favorite("line:french-defense:" + ADVANCE)
    store.add_result(run(0))

    again = JsonFileProfileStore(path)

    assert again.settings() == {"theme": "dark"}
    assert again.favorites() == ["line:french-defense:" + ADVANCE]
    assert again.results() == [run(0)]


def test_api_saves_profile_and_one_result_per_finished_run():
    client = TestClient(app)
    assert client.put("/api/profile/settings", json={"sound": False}).json() == {"sound": False}
    key = "variation:french-defense:Advance%2FVariation"
    assert client.put(f"/api/profile/favorites/{key}").status_code == 204
    assert client.put("/api/profile/favorites/nope").status_code == 400
    profile = client.get("/api/profile").json()
    assert profile["settings"] == {"sound": False}
    assert profile["favorites"] == ["variation:french-defense:Advance/Variation"]

    start = client.post("/api/training", json={
        "opening_id": "french-defense", "line_id": ADVANCE, "color": "white", "depth": 5,
    }).json()
    path = f"/api/training/{start['session_id']}/move"
    client.post(path, json={"move": "d2d3"})  # one mistake
    for move in ("e2e4", "d2d4", "e4e5"):
        result = client.post(path, json={"move": move}).json()
    assert result["done"]

    [line] = [item for item in client.get("/api/stats").json()["lines"] if item["line_id"] == ADVANCE]
    assert (line["attempts"], line["clean"], line["streak"], line["checked"]) == (1, 0, 0, False)


def test_patch_changes_only_the_settings_sent():
    client = TestClient(app)
    client.put("/api/profile/settings", json={"theme": "dark", "sound": True, "engine": {"depth": 10, "lines": 3}})

    client.patch("/api/profile/settings", json={"sound": False})  # one browser
    answer = client.patch("/api/profile/settings", json={"theme": "light", "engine": {"depth": 14}}).json()  # another

    assert answer == {"theme": "light", "sound": False, "engine": {"depth": 14, "lines": 3}}
    assert client.get("/api/profile").json()["settings"] == answer


def test_settings_changed_at_the_same_time_are_all_kept(tmp_path):
    from concurrent.futures import ThreadPoolExecutor

    path = tmp_path / "profile.json"
    store = JsonFileProfileStore(path)  # nothing saved yet

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda n: store.update_settings({f"key{n}": n, "engine": {f"key{n}": n}}), range(50)))

    keys = {f"key{n}": n for n in range(50)}
    assert JsonFileProfileStore(path).settings() == {**keys, "engine": keys}


def test_the_json_store_keeps_every_change_when_threads_write_at_once(tmp_path):
    """The review worker and the request threads share one local store."""
    from concurrent.futures import ThreadPoolExecutor

    from chess_analyzer.storage import JsonFileProfileStore

    path = tmp_path / "profile.json"
    store = JsonFileProfileStore(path)
    keys = [f"opening:test-{number}" for number in range(200)]

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(store.add_favorite, keys))

    assert sorted(store.favorites()) == sorted(keys)
    assert sorted(JsonFileProfileStore(path).favorites()) == sorted(keys)
