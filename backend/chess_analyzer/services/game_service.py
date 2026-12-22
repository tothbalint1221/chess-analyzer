import re
from dataclasses import dataclass, replace
from datetime import datetime, timezone

from chess_analyzer.games.filters import ANY, COLORS, GameFilter
from chess_analyzer.analysis import OpeningRecognizer
from chess_analyzer.domain import Game
from chess_analyzer.games import GameSource, read_games
from chess_analyzer.games.pgn import build_game, is_standard_start, pgn_source_id
from chess_analyzer.storage import GameStore

LIMITS = (10, 25, 50, 100, None)
"""None means every game, up to MAX_GAMES."""
MAX_GAMES = 2000
MAX_PGN_BYTES = 2_000_000
MAX_PAGE = 200
USERNAME = re.compile(r"[A-Za-z0-9_-]{2,30}")


class InvalidGameRequestError(ValueError):
    """The import or review request cannot be done as asked."""


class UnknownGameError(KeyError):
    """There is no saved game with the given id."""


@dataclass(frozen=True)
class ImportResult:
    imported: int
    skipped: int
    """Already saved before."""
    games: list[Game]


class GameService:
    """Imports games from PGN, chess.com or Lichess and keeps them in the profile."""

    def __init__(self, store: GameStore, sources: dict[str, GameSource], recognizer: OpeningRecognizer) -> None:
        self._store = store
        self._sources = sources
        self._recognizer = recognizer

    def import_games(self, source: str, username: str | None, pgn: str | None, time_classes: list[str],
                     limit: int | None, opponent: str | None = None, color: str = ANY) -> ImportResult:
        if limit not in LIMITS:
            raise InvalidGameRequestError("Limit must be 10, 25, 50, 100 or empty for all")
        opponent = (opponent or "").strip() or None
        if opponent and not USERNAME.fullmatch(opponent):
            raise InvalidGameRequestError("Give a valid opponent name")
        if color not in COLORS:
            raise InvalidGameRequestError(f"Color must be one of: {', '.join(COLORS)}")
        if source == "pgn" and color != ANY:
            raise InvalidGameRequestError("A pasted PGN has no player, so it cannot be filtered by color")
        keep = GameFilter(opponent, color)
        count = limit or MAX_GAMES
        now = datetime.now(timezone.utc)
        if source == "pgn":
            games = self._from_pgn(pgn, count, now, keep)
        elif source in self._sources:
            games = self._from_site(source, username, time_classes, count, now, keep)
        else:
            raise InvalidGameRequestError("Source must be chesscom, lichess or pgn")
        games = [self._named(game) for game in games]
        added = set(self._store.add_games(games))
        return ImportResult(len(added), len(games) - len(added), games)

    def games(self, limit: int, offset: int) -> tuple[list[Game], int]:
        if not 1 <= limit <= MAX_PAGE or offset < 0:
            raise InvalidGameRequestError(f"Limit must be from 1 to {MAX_PAGE} and offset not negative")
        return self._store.games(limit, offset), self._store.game_count()

    def game(self, game_id: str) -> Game:
        game = self._store.game(game_id)
        if game is None:
            raise UnknownGameError(f"No game {game_id!r}")
        return game

    def close(self) -> None:
        for source in self._sources.values():
            source.close()

    def _from_pgn(self, pgn: str | None, count: int, now: datetime, keep: GameFilter) -> list[Game]:
        if not pgn or not pgn.strip():
            raise InvalidGameRequestError("Paste a PGN to import")
        if len(pgn.encode("utf-8")) > MAX_PGN_BYTES:
            raise InvalidGameRequestError("The PGN is larger than 2 MB")
        parsed = read_games(pgn, MAX_GAMES if keep.opponent else count)
        if not parsed:
            raise InvalidGameRequestError("No standard chess game with legal moves was found in the PGN")
        games = [build_game(game, "pgn", pgn_source_id(game), now) for game in parsed]
        return [game for game in games if keep.matches(game)][:count]

    def _from_site(self, source: str, username: str | None, time_classes: list[str], count: int,
                   now: datetime, keep: GameFilter) -> list[Game]:
        site = self._sources[source]
        if not username or not USERNAME.fullmatch(username):
            raise InvalidGameRequestError("Give a valid username")
        chosen = set(time_classes)
        if not chosen or not chosen <= set(site.time_classes):
            raise InvalidGameRequestError(f"Time classes must be some of: {', '.join(site.time_classes)}")
        return site.fetch(username, chosen, count, now, keep)

    def _named(self, game: Game) -> Game:
        """The opening name from our catalog, so it matches the rest of the app."""
        if not is_standard_start(game.start_fen):
            return game
        try:
            opening = self._recognizer.recognize(list(game.moves))
        except ValueError:
            return game
        if opening is None:
            return game
        name = opening.opening_name
        if opening.line_name and opening.line_name != name:
            name = f"{name}: {opening.line_name}"
        return replace(game, opening=name)
