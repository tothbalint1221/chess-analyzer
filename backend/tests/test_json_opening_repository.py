import json

import pytest

from chess_analyzer.openings import JsonOpeningRepository, UnknownOpeningError


def test_loads_the_french_defense_from_the_shipped_data():
    french = JsonOpeningRepository().get("french")

    assert french.name == "French Defense"
    assert [line.id for line in french.lines] == ["advance", "exchange", "winawer"]
    assert french.line("winawer").moves == ("e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "f8b4")


def test_unknown_opening_raises():
    with pytest.raises(UnknownOpeningError):
        JsonOpeningRepository().get("sicilian")


def test_every_json_file_in_the_folder_is_an_opening(tmp_path):
    for opening_id, name in [("b", "Beta"), ("a", "Alpha")]:
        data = {"id": opening_id, "name": name, "lines": [{"id": "main", "name": "Main", "moves": ["e2e4"]}]}
        (tmp_path / f"{opening_id}.json").write_text(json.dumps(data), encoding="utf-8")

    assert [opening.name for opening in JsonOpeningRepository(tmp_path).all()] == ["Alpha", "Beta"]
