import os
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from pathlib import Path

import httpx

from chess_analyzer.domain import MasterMove, MasterOpening, MastersPosition
from chess_analyzer.explorer.masters import (
    NO_TOKEN,
    RATE_LIMITED,
    UNAVAILABLE,
    ExplorerUnavailableError,
    MastersExplorer,
    NoMastersExplorer,
)

MASTERS_URL = "https://explorer.lichess.ovh/masters"
MAX_MOVES = 12
TIMEOUT_SECONDS = 5.0
CACHE_SIZE = 1000
CACHE_SECONDS = 24 * 60 * 60
RATE_LIMIT_PAUSE = 60.0
"""After a 429, Lichess asks clients to wait a minute before the next request."""
ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


def find_token() -> str | None:
    """LICHESS_TOKEN from the environment, otherwise from the project's private .env file.
    LICHESS_TOKEN set to an empty value means: no token (the tests use this)."""
    token = os.environ.get("LICHESS_TOKEN")
    if token is None and ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            name, _, value = line.partition("=")
            if name.strip().lstrip("\ufeff") == "LICHESS_TOKEN":
                token = value.strip().strip('"').strip("'")
    return token or None


def create_masters_explorer() -> MastersExplorer:
    token = find_token()
    return LichessMastersExplorer(token) if token else NoMastersExplorer()


def position_key(fen: str) -> str:
    """Pieces, side to move, castling and en passant: the move counters do not change the answer."""
    return " ".join(fen.split()[:4])


def parse(data: dict) -> MastersPosition:
    moves = [
        MasterMove(item["uci"], item["san"], item["white"] + item["draws"] + item["black"],
                   item["white"], item["draws"], item["black"])
        for item in data.get("moves", [])
    ]
    moves.sort(key=lambda move: move.games, reverse=True)
    opening = data.get("opening")
    return MastersPosition(
        tuple(moves[:MAX_MOVES]),
        data.get("white", 0) + data.get("draws", 0) + data.get("black", 0),
        MasterOpening(opening["eco"], opening["name"]) if opening else None,
    )


class LichessMastersExplorer(MastersExplorer):
    """The Lichess masters database. Answers are kept for a day, so a position is asked once,
    and after a 429 no request goes out for a minute. The token stays on the server."""

    def __init__(self, token: str, client: httpx.Client | None = None,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self._client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
        self._headers = {"Authorization": f"Bearer {token}", "User-Agent": "chess-analyzer"}
        self._clock = clock
        self._cache: OrderedDict[str, tuple[float, MastersPosition]] = OrderedDict()
        self._paused_until = 0.0
        self._lock = threading.Lock()

    def position(self, fen: str) -> MastersPosition:
        key = position_key(fen)
        with self._lock:
            cached = self._cache.get(key)
            if cached and self._clock() - cached[0] < CACHE_SECONDS:
                self._cache.move_to_end(key)
                return cached[1]
            if self._clock() < self._paused_until:
                raise ExplorerUnavailableError(RATE_LIMITED, "Lichess asked to wait; try again in a minute")
        result = self._fetch(key)
        with self._lock:
            self._cache[key] = (self._clock(), result)
            self._cache.move_to_end(key)
            while len(self._cache) > CACHE_SIZE:
                self._cache.popitem(last=False)
        return result

    def _fetch(self, fen: str) -> MastersPosition:
        try:
            response = self._client.get(
                MASTERS_URL, params={"fen": fen, "moves": MAX_MOVES, "topGames": 0}, headers=self._headers
            )
        except httpx.HTTPError:
            raise ExplorerUnavailableError(UNAVAILABLE, "Lichess cannot be reached") from None
        if response.status_code == 429:
            with self._lock:
                self._paused_until = self._clock() + RATE_LIMIT_PAUSE
            raise ExplorerUnavailableError(RATE_LIMITED, "Lichess asked to wait; try again in a minute")
        if response.status_code == 401:
            raise ExplorerUnavailableError(NO_TOKEN, "Lichess rejected the token (LICHESS_TOKEN)")
        if response.status_code != 200:
            raise ExplorerUnavailableError(UNAVAILABLE, f"Lichess answered {response.status_code}")
        try:
            return parse(response.json())
        except (ValueError, KeyError, TypeError):
            raise ExplorerUnavailableError(UNAVAILABLE, "Lichess sent an unexpected answer") from None

    def close(self) -> None:
        self._client.close()
