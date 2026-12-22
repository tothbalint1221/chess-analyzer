import json
from abc import ABC, abstractmethod
from datetime import datetime, timezone

import httpx

from chess_analyzer.domain import Game
from chess_analyzer.games.filters import GameFilter
from chess_analyzer.games.pgn import build_game, read_games

UNAVAILABLE = "unavailable"
RATE_LIMITED = "rate_limited"
USER_AGENT = "chess-analyzer"


class UnknownPlayerError(KeyError):
    """The site has no player with this name."""


class GameSourceUnavailableError(RuntimeError):
    """The site cannot be read now. reason is UNAVAILABLE or RATE_LIMITED."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


class GameSource(ABC):
    """Downloads a player's games from one site, newest first."""

    time_classes: tuple[str, ...]

    @abstractmethod
    def fetch(self, username: str, time_classes: set[str], limit: int, imported_at: datetime,
              keep: GameFilter = GameFilter()) -> list[Game]:
        """Up to limit games that keep matches, newest first."""

    def close(self) -> None:
        """Frees connections when the server stops. Nothing to free by default."""


def check_status(response: httpx.Response, site: str, username: str) -> None:
    if response.status_code == 404:
        raise UnknownPlayerError(f"{site} has no player named {username!r}")
    if response.status_code == 429:
        raise GameSourceUnavailableError(RATE_LIMITED, f"{site} asked to wait; try again in a minute")
    if response.status_code != 200:
        raise GameSourceUnavailableError(UNAVAILABLE, f"{site} answered {response.status_code}")


class ChessComSource(GameSource):
    """The chess.com public API: no token. Reads the monthly archives from the newest one
    until enough games are found."""

    ARCHIVES = "https://api.chess.com/pub/player/{}/games/archives"
    time_classes = ("bullet", "blitz", "rapid", "daily")

    def __init__(self, client: httpx.Client | None = None) -> None:
        self._client = client or httpx.Client(timeout=15.0, headers={"User-Agent": USER_AGENT})

    def fetch(self, username: str, time_classes: set[str], limit: int, imported_at: datetime,
              keep: GameFilter = GameFilter()) -> list[Game]:
        archives = self._get(self.ARCHIVES.format(username.lower()), username).get("archives", [])
        games: list[Game] = []
        for archive in reversed(archives):
            month = self._get(archive, username).get("games", [])
            for item in sorted(month, key=lambda game: game.get("end_time", 0), reverse=True):
                if item.get("rules") != "chess" or item.get("time_class") not in time_classes:
                    continue
                parsed = read_games(item.get("pgn", ""), 1)
                if not parsed:
                    continue
                url = item.get("url")
                end = item.get("end_time")
                game = build_game(
                    parsed[0], "chesscom", item.get("uuid") or (url or "").rsplit("/", 1)[-1], imported_at,
                    url=url, time_class=item["time_class"],
                    played_at=datetime.fromtimestamp(end, timezone.utc) if end else None, username=username,
                )
                if not keep.matches(game):
                    continue
                games.append(game)
                if len(games) >= limit:
                    return games
        return games

    def _get(self, url: str, username: str) -> dict:
        try:
            response = self._client.get(url)
        except httpx.HTTPError:
            raise GameSourceUnavailableError(UNAVAILABLE, "chess.com cannot be reached") from None
        check_status(response, "chess.com", username)
        try:
            return response.json()
        except ValueError:
            raise GameSourceUnavailableError(UNAVAILABLE, "chess.com sent an unexpected answer") from None

    def close(self) -> None:
        self._client.close()


class LichessSource(GameSource):
    """The Lichess game export, streamed as one JSON object per line. Works without a token;
    with one, Lichess sends the games faster."""

    EXPORT = "https://lichess.org/api/games/user/{}"
    time_classes = ("bullet", "blitz", "rapid", "classical", "correspondence")

    def __init__(self, token: str | None = None, client: httpx.Client | None = None) -> None:
        headers = {"User-Agent": USER_AGENT, "Accept": "application/x-ndjson"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        self._client = client or httpx.Client(timeout=httpx.Timeout(10.0, read=60.0))
        self._headers = headers

    def fetch(self, username: str, time_classes: set[str], limit: int, imported_at: datetime,
              keep: GameFilter = GameFilter()) -> list[Game]:
        params = {"max": limit, "perfType": ",".join(sorted(time_classes)), "pgnInJson": "true",
                  "clocks": "true", "evals": "false", "opening": "false"}
        if keep.opponent:  # Lichess filters before max, so the limit counts matching games only
            params["vs"] = keep.opponent
        if keep.color != "any":
            params["color"] = keep.color
        games: list[Game] = []
        try:
            with self._client.stream("GET", self.EXPORT.format(username), params=params,
                                     headers=self._headers) as response:
                if response.status_code != 200:
                    response.read()
                check_status(response, "Lichess", username)
                for line in response.iter_lines():
                    if not line.strip():
                        continue
                    item = json.loads(line)
                    if item.get("variant") not in ("standard", "fromPosition"):
                        continue
                    parsed = read_games(item.get("pgn", ""), 1)
                    if not parsed:
                        continue
                    played = item.get("lastMoveAt") or item.get("createdAt")
                    game = build_game(
                        parsed[0], "lichess", item["id"], imported_at, url=f"https://lichess.org/{item['id']}",
                        time_class=item.get("speed"),
                        played_at=datetime.fromtimestamp(played / 1000, timezone.utc) if played else None,
                        username=username,
                    )
                    if keep.matches(game):
                        games.append(game)
        except UnknownPlayerError:  # a KeyError too: it must not turn into "unexpected answer" below
            raise
        except httpx.HTTPError:
            raise GameSourceUnavailableError(UNAVAILABLE, "Lichess cannot be reached") from None
        except (ValueError, KeyError):
            raise GameSourceUnavailableError(UNAVAILABLE, "Lichess sent an unexpected answer") from None
        return games[:limit]

    def close(self) -> None:
        self._client.close()
