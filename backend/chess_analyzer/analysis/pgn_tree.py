"""Reads a PGN with all its side lines and comments, or a bare FEN, for the analysis board."""

import io
from dataclasses import dataclass

import chess
import chess.pgn

MAX_TEXT_BYTES = 1_000_000
STANDARD_VARIANTS = ("standard", "chess", "from position")


class InvalidPgnError(ValueError):
    """The text is neither a readable PGN nor a legal FEN. The message says what is wrong."""


@dataclass(frozen=True)
class TreeMove:
    uci: str
    san: str
    comment: str | None
    variations: tuple[tuple["TreeMove", ...], ...]
    """Lines played instead of this move, each a list of moves like the main line."""


@dataclass(frozen=True)
class AnalysisTree:
    start_fen: str
    headers: dict[str, str]
    moves: tuple[TreeMove, ...]
    """The main line."""
    has_more: bool
    """The PGN held more games; only the first was read."""


def parse_analysis(text: str) -> AnalysisTree:
    text = text.strip()
    if not text:
        raise InvalidPgnError("Paste a PGN or a FEN")
    if len(text.encode("utf-8")) > MAX_TEXT_BYTES:
        raise InvalidPgnError("The text is larger than 1 MB")
    if not text.startswith("[") and "/" in text.split()[0]:
        return AnalysisTree(fen_position(text), {}, (), False)

    stream = io.StringIO(text)
    game = chess.pgn.read_game(stream)
    if game is None:
        raise InvalidPgnError("No game was found in the PGN")
    if game.errors:
        raise InvalidPgnError(f"The PGN cannot be read: {game.errors[0]}")
    if game.headers.get("Variant", "Standard").lower() not in STANDARD_VARIANTS:
        raise InvalidPgnError(f"Only standard chess is supported, not {game.headers['Variant']}")
    board = game.board()
    if not board.is_valid():
        raise InvalidPgnError("The starting position in the PGN is not legal")
    headers = {name: value for name, value in game.headers.items() if value not in ("?", "????.??.??", "")}
    return AnalysisTree(board.fen(), headers, line(game), chess.pgn.read_game(stream) is not None)


def fen_position(text: str) -> str:
    try:
        board = chess.Board(text)
    except ValueError:
        raise InvalidPgnError("The FEN cannot be read") from None
    if not board.is_valid():
        raise InvalidPgnError("The FEN is not a legal position")
    return board.fen()


def line(node: chess.pgn.GameNode) -> tuple[TreeMove, ...]:
    """The moves from node on, following the main line; side lines nest only as deep as they branch."""
    moves = []
    while node.variations:
        main, *others = node.variations
        moves.append(TreeMove(
            main.move.uci(), main.san(), main.comment.strip() or None,
            tuple((tree_move(other),) + line(other) for other in others),
        ))
        node = main
    return tuple(moves)


def tree_move(node: chess.pgn.ChildNode) -> TreeMove:
    """The first move of a side line. Its alternatives are its siblings, listed on the main move already."""
    return TreeMove(node.move.uci(), node.san(), node.comment.strip() or None, ())
