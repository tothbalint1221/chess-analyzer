"""What a move does on the board, for the arrows of the game review. Plain rules on the position,
no engine: a threat, a fork, a pin, or a piece left hanging."""

from dataclasses import dataclass

import chess

from chess_analyzer.games.material import PIECE_VALUES


@dataclass(frozen=True)
class Motif:
    kind: str
    """threat, fork, pin or hanging"""
    source: str
    """The square the arrows start from."""
    targets: tuple[str, ...]


def worth(board: chess.Board, square: chess.Square) -> int:
    piece = board.piece_at(square)
    return 100 if piece.piece_type == chess.KING else PIECE_VALUES[piece.piece_type]


def targets_of(board: chess.Board, square: chess.Square) -> list[chess.Square]:
    """The opponent pieces the piece on square attacks that are worth taking:
    the king, anything worth more, or anything undefended."""
    mover = board.color_at(square)
    value = worth(board, square)
    found = []
    for target in board.attacks(square):
        piece = board.piece_at(target)
        if piece is None or piece.color == mover:
            continue
        if piece.piece_type == chess.KING or worth(board, target) > value or not board.attackers(not mover, target):
            found.append(target)
    return found


def motifs(before: chess.Board, move: chess.Move) -> list[Motif]:
    """before is the position the move is played in."""
    board = before.copy(stack=False)
    board.push(move)
    mover = not board.turn
    moved = move.to_square
    found: list[Motif] = []

    targets = targets_of(board, moved)
    if len(targets) >= 2:
        found.append(Motif("fork", chess.square_name(moved), tuple(map(chess.square_name, targets))))
    elif targets:
        found.append(Motif("threat", chess.square_name(moved), (chess.square_name(targets[0]),)))

    if board.piece_type_at(moved) in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        king = board.king(not mover)
        for square in chess.SquareSet(board.occupied_co[not mover]):
            if square != king and board.is_pinned(not mover, square) and moved in board.pin(not mover, square):
                found.append(Motif("pin", chess.square_name(moved),
                                   (chess.square_name(square), chess.square_name(king))))

    for square in chess.SquareSet(board.occupied_co[mover]):
        if board.piece_type_at(square) == chess.KING:
            continue
        attackers = board.attackers(not mover, square)
        already = square != moved and square in hanging_before(before, mover)
        if attackers and not board.attackers(mover, square) and not already:
            found.append(Motif("hanging", chess.square_name(square), tuple(map(chess.square_name, attackers))))
    pinned = {motif.targets[0] for motif in found if motif.kind == "pin"}
    return [motif for motif in found if not (motif.kind == "threat" and motif.targets[0] in pinned)]


def hanging_before(board: chess.Board, color: chess.Color) -> chess.SquareSet:
    """The pieces of color already hanging before the move: those are not news."""
    return chess.SquareSet(
        square for square in chess.SquareSet(board.occupied_co[color])
        if board.attackers(not color, square) and not board.attackers(color, square)
    )
