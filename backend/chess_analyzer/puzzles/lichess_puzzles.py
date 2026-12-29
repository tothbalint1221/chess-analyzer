"""More puzzles from the Lichess API when a filter finds nothing new in the catalog.

Asked without a token: then the difficulty is relative to 1500 and Lichess saves nothing about the
player, so the Lichess puzzle rating never changes. Results are never sent back."""

import random

import chess
import httpx

from chess_analyzer.domain import Puzzle
from chess_analyzer.domain.puzzle import LICHESS

BATCH_URL = "https://lichess.org/api/puzzle/batch/{angle}"
BATCH_SIZE = 50
"""The most Lichess gives at once."""
TIMEOUT_SECONDS = 10.0
DIFFICULTIES = {"easiest": -600, "easier": -300, "normal": 0, "harder": 300, "hardest": 600}
"""Lichess's steps around the rating, here 1500 (no token)."""


def difficulty(rating_min: int, rating_max: int) -> str:
    """The step nearest the middle of the range: Lichess cannot be asked for an exact range."""
    middle = (rating_min + rating_max) / 2 - 1500
    return min(DIFFICULTIES, key=lambda name: abs(DIFFICULTIES[name] - middle))


def puzzle_from_api(item: dict) -> Puzzle:
    """The API gives the game up to and with the opponent's move; the dump format starts before it."""
    board = chess.Board()
    sans = item["game"]["pgn"].split()
    for san in sans[:-1]:
        board.push_san(san)
    fen = board.fen()
    last = board.parse_san(sans[-1]).uci()
    data = item["puzzle"]
    return Puzzle(id=data["id"], fen=fen, moves=(last, *data["solution"]), rating=int(data["rating"]),
                  themes=tuple(data.get("themes", ())), source=LICHESS, plays=data.get("plays"),
                  history=tuple(move.uci() for move in board.move_stack))


class LichessPuzzles:
    def __init__(self, client: httpx.Client | None = None) -> None:
        self._client = client or httpx.Client(timeout=TIMEOUT_SECONDS, headers={"User-Agent": "chess-analyzer"})

    def close(self) -> None:
        self._client.close()

    def batch(self, rating_min: int, rating_max: int, themes: list[str]) -> list[Puzzle]:
        """Up to BATCH_SIZE puzzles of one of the themes (Lichess filters by one) near the range.
        Empty when Lichess does not answer: the catalog is the main source, this only adds to it."""
        angle = random.choice(themes) if themes else "mix"
        try:
            response = self._client.get(BATCH_URL.format(angle=angle), params={
                "nb": BATCH_SIZE, "difficulty": difficulty(rating_min, rating_max)})
            response.raise_for_status()
            items = response.json().get("puzzles", [])
            return [puzzle_from_api(item) for item in items]
        except (httpx.HTTPError, ValueError, KeyError):
            return []
