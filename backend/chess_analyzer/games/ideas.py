"""Ideas the review acknowledges without changing a label. A transposition: the player made the
engine's move one turn later, after another move of the plan, and the position is the same as if
the moves had been played in the engine's order. Proven on the board, so it is a fact, not a guess."""

from dataclasses import dataclass

import chess

from chess_analyzer.domain import ReviewedMove


@dataclass(frozen=True)
class Idea:
    kind: str
    """transposition"""
    better: str
    """The engine's move, the order that was more accurate."""
    reply: str | None
    """The engine's reply to the played order, when the opponent played another move. Not a proof
    that it was stronger: equal moves may rank either way."""
    completed: int
    """The ply where the plan was complete."""


def transposition(board: chess.Board, moves: list[ReviewedMove], index: int) -> Idea | None:
    """board is the position before moves[index]."""
    if index + 2 >= len(moves):
        return None
    first, reply, second = moves[index], moves[index + 1], moves[index + 2]
    if first.best is None or first.uci == first.best or second.uci != first.best:
        return None
    played = board.copy(stack=False)
    for uci in (first.uci, reply.uci, second.uci):
        played.push_uci(uci)
    swapped = board.copy(stack=False)
    for uci in (first.best, reply.uci, first.uci):
        move = chess.Move.from_uci(uci)
        if not swapped.is_legal(move):
            return None
        swapped.push(move)
    # EPD: pieces, side to move, castling and a capturable en passant square, without the clocks.
    if swapped.epd() != played.epd():
        return None
    engine_reply = reply.best if reply.best not in (None, reply.uci) else None
    return Idea("transposition", first.best, engine_reply, second.ply)


def ideas(start_fen: str, moves: list[ReviewedMove]) -> list[Idea | None]:
    """For each reviewed ply, the idea its move started, if any."""
    board = chess.Board(start_fen)
    found = []
    for index, move in enumerate(moves):
        found.append(transposition(board, moves, index))
        board.push_uci(move.uci)
    return found
