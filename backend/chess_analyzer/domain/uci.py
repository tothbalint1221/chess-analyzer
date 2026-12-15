import re

_UCI_MOVE = re.compile(r"^[a-h][1-8][a-h][1-8][qrbn]?$")


def is_uci_move(move: str) -> bool:
    """True if the text looks like a UCI move, for example "e2e4" or "e7e8q"."""
    return bool(_UCI_MOVE.match(move))
