import json
import os
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from chess_analyzer.domain import Repertoire, TrainingResult
from chess_analyzer.storage.memory_store import InMemoryProfileStore

DEFAULT_PROFILE_FILE = Path(__file__).resolve().parents[2] / ".local" / "profile.json"


class JsonFileProfileStore(InMemoryProfileStore):
    """The local profile in one JSON file, used when the app runs without a database.
    Reads the file once, rewrites it after every change."""

    def __init__(self, path: Path = DEFAULT_PROFILE_FILE) -> None:
        super().__init__()
        self._path = Path(path)
        if self._path.exists():
            data = json.loads(self._path.read_text(encoding="utf-8"))
            self._settings = data.get("settings")
            self._favorites = list(data.get("favorites", []))
            self._results = [
                TrainingResult(**{**item, "finished_at": datetime.fromisoformat(item["finished_at"])})
                for item in data.get("results", [])
            ]
            for item in data.get("repertoires", []):
                repertoire = Repertoire(
                    item["id"], item["name"], tuple(tuple(line) for line in item["lines"]),
                    datetime.fromisoformat(item["created_at"]), datetime.fromisoformat(item["updated_at"]),
                )
                self._repertoires[repertoire.id] = repertoire

    def save_settings(self, settings: dict[str, Any]) -> None:
        super().save_settings(settings)
        self._write()

    def add_favorite(self, key: str) -> None:
        super().add_favorite(key)
        self._write()

    def remove_favorite(self, key: str) -> None:
        super().remove_favorite(key)
        self._write()

    def add_result(self, result: TrainingResult) -> None:
        super().add_result(result)
        self._write()

    def save_repertoire(self, repertoire: Repertoire) -> None:
        super().save_repertoire(repertoire)
        self._write()

    def delete_repertoire(self, repertoire_id: str) -> None:
        super().delete_repertoire(repertoire_id)
        self._write()

    def _write(self) -> None:
        data = {
            "settings": self._settings,
            "favorites": self._favorites,
            "results": [{**asdict(result), "finished_at": result.finished_at.isoformat()} for result in self._results],
            "repertoires": [
                {"id": item.id, "name": item.name, "lines": [list(line) for line in item.lines],
                 "created_at": item.created_at.isoformat(), "updated_at": item.updated_at.isoformat()}
                for item in self._repertoires.values()
            ],
        }
        self._path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self._path.with_suffix(".tmp")
        temporary.write_text(json.dumps(data, indent=1), encoding="utf-8")
        os.replace(temporary, self._path)  # never leaves a half-written file
