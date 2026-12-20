import hashlib
import io
from dataclasses import dataclass
from datetime import datetime, timezone

import chess
import chess.pgn

from chess_analyzer.domain import Game

RESULTS = ("1-0", "0-1", "1/2-1/2")
STANDARD_VARIANTS = ("standard", "chess", "from position")


@dataclass(frozen=True)
class ParsedGame:
    headers: dict[str, str]
    start_fen: str
    moves: tuple[str, ...]
    pgn: str
    clocks: tuple[float | None, ...] | None = None


def read_games(text: str, limit: int | None = None) -> list[ParsedGame]:
    """The standard-chess games of a PGN text, in file order. Games with an illegal move,
    another variant or no moves are left out."""
    stream = io.StringIO(text)
    games: list[ParsedGame] = []
    while limit is None or len(games) < limit:
        game = chess.pgn.read_game(stream)
        if game is None:
            break
        if game.errors or game.headers.get("Variant", "Standard").lower() not in STANDARD_VARIANTS:
            continue
        moves = tuple(move.uci() for move in game.mainline_moves())
        if not moves:
            continue
        exporter = chess.pgn.StringExporter(headers=True, variations=False, comments=False)
        games.append(ParsedGame(dict(game.headers), game.board().fen(), moves, game.accept(exporter), clocks(game)))
    return games


def clocks(game: chess.pgn.Game) -> tuple[float | None, ...] | None:
    """The %clk of each ply, in seconds; None when no ply has one."""
    found = tuple(None if (left := node.clock()) is None else round(left, 1) for node in game.mainline())
    return found if any(left is not None for left in found) else None


def header_date(headers: dict[str, str]) -> datetime | None:
    """UTCDate and UTCTime when there, otherwise Date. None when the date is unknown."""
    date = headers.get("UTCDate") or headers.get("Date") or ""
    time = headers.get("UTCTime") or "00:00:00"
    try:
        return datetime.strptime(f"{date} {time}", "%Y.%m.%d %H:%M:%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def header_elo(value: str | None) -> int | None:
    return int(value) if value and value.isdigit() else None


def pgn_source_id(game: ParsedGame) -> str:
    """The same game pasted twice gets the same id."""
    key = "|".join([*(game.headers.get(name, "") for name in ("Event", "Site", "Date", "Round", "White", "Black")),
                    game.start_fen, *game.moves])
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def build_game(
    game: ParsedGame,
    source: str,
    source_id: str,
    imported_at: datetime,
    url: str | None = None,
    time_class: str | None = None,
    played_at: datetime | None = None,
    username: str | None = None,
) -> Game:
    headers = game.headers
    white, black = headers.get("White", "?"), headers.get("Black", "?")
    user_color = None
    if username:
        if white.lower() == username.lower():
            user_color = "white"
        elif black.lower() == username.lower():
            user_color = "black"
    result = headers.get("Result", "*")
    return Game(
        id=f"{source}-{source_id}",
        source=source,
        url=url,
        white=white,
        black=black,
        white_elo=header_elo(headers.get("WhiteElo")),
        black_elo=header_elo(headers.get("BlackElo")),
        result=result if result in RESULTS else "*",
        played_at=played_at or header_date(headers),
        time_class=time_class,
        user_color=user_color,
        opening=None,
        start_fen=game.start_fen,
        moves=game.moves,
        pgn=game.pgn,
        imported_at=imported_at,
        clocks=game.clocks,
    )


def is_standard_start(fen: str) -> bool:
    return fen == chess.STARTING_FEN
