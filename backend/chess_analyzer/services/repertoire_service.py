import secrets
from datetime import datetime, timezone

import chess

from chess_analyzer.domain import Repertoire
from chess_analyzer.storage import FavoriteStore, RepertoireStore

ID_PREFIX = "my-"
MAX_NAME = 60
MAX_LINES = 200
MAX_MOVES = 60


class InvalidRepertoireError(ValueError):
    """The name or a line breaks the rules. The API answers 422."""


class UnknownRepertoireError(KeyError):
    """There is no repertoire with the given id."""


def clean_lines(lines: list[list[str]]) -> tuple[tuple[str, ...], ...]:
    """Checks every line and keeps only the leaves of the move tree: a line that repeats
    another or is the start of a longer one is dropped. The order stays as sent."""
    if not 1 <= len(lines) <= MAX_LINES:
        raise InvalidRepertoireError(f"A repertoire needs 1 to {MAX_LINES} lines")
    checked = []
    for number, moves in enumerate(lines, start=1):
        if not 1 <= len(moves) <= MAX_MOVES:
            raise InvalidRepertoireError(f"Line {number} needs 1 to {MAX_MOVES} moves")
        board, uci = chess.Board(), []
        for ply, move in enumerate(moves, start=1):
            try:
                parsed = board.parse_uci(move)
            except ValueError:
                raise InvalidRepertoireError(f"Line {number}: illegal move {move!r} at ply {ply}") from None
            board.push(parsed)
            uci.append(parsed.uci())
        checked.append(tuple(uci))
    leaves = []
    for line in checked:
        is_prefix = any(len(other) > len(line) and other[: len(line)] == line for other in checked)
        if not is_prefix and line not in leaves:
            leaves.append(line)
    return tuple(leaves)


def clean_name(name: str) -> str:
    name = name.strip()
    if not 1 <= len(name) <= MAX_NAME:
        raise InvalidRepertoireError(f"The name needs 1 to {MAX_NAME} characters")
    return name


class RepertoireService:
    """Creates, changes and deletes the profile's repertoires. A new one becomes a favorite;
    deleting one removes its favorites but keeps its training results."""

    def __init__(self, store: RepertoireStore, favorites: FavoriteStore) -> None:
        self._store = store
        self._favorites = favorites

    def all(self) -> list[Repertoire]:
        return sorted(self._store.repertoires(), key=lambda repertoire: repertoire.name.lower())

    def create(self, name: str, lines: list[list[str]]) -> Repertoire:
        now = datetime.now(timezone.utc)
        repertoire = Repertoire(ID_PREFIX + secrets.token_hex(4), clean_name(name), clean_lines(lines), now, now)
        self._store.save_repertoire(repertoire)
        self._favorites.add_favorite(f"opening:{repertoire.id}")
        return repertoire

    def update(self, repertoire_id: str, name: str, lines: list[list[str]]) -> Repertoire:
        old = self._get(repertoire_id)
        repertoire = Repertoire(old.id, clean_name(name), clean_lines(lines), old.created_at, datetime.now(timezone.utc))
        self._store.save_repertoire(repertoire)
        return repertoire

    def delete(self, repertoire_id: str) -> None:
        self._get(repertoire_id)
        self._store.delete_repertoire(repertoire_id)
        for key in self._favorites.favorites():
            if key.split(":")[1:2] == [repertoire_id]:  # opening:<id>, variation:<id>:..., line:<id>:...
                self._favorites.remove_favorite(key)

    def _get(self, repertoire_id: str) -> Repertoire:
        for repertoire in self._store.repertoires():
            if repertoire.id == repertoire_id:
                return repertoire
        raise UnknownRepertoireError(f"No repertoire '{repertoire_id}'")
