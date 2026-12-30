import chess

from chess_analyzer.analysis import HumanMoveModel
from chess_analyzer.domain import HumanEstimate, HumanMove

MAX_ELO = 5000
"""The model accepts 0-5000, but learned from players between about 600 and 2600."""


class HumanMoveService:
    """Checks the request, replays the line and lists the legal moves by how likely a person is to play them."""

    def __init__(self, model: HumanMoveModel) -> None:
        self._model = model

    def estimate(self, start_fen: str, moves: list[str], white_elo: int, black_elo: int) -> HumanEstimate:
        if not (0 <= white_elo <= MAX_ELO and 0 <= black_elo <= MAX_ELO):
            raise ValueError(f"Ratings must be from 0 to {MAX_ELO}")
        try:
            start = chess.Board(start_fen)
        except ValueError:
            raise ValueError("Invalid FEN") from None
        if not start.is_valid():
            raise ValueError("The FEN is not a legal position")
        board, line = start.copy(), []
        for text in moves:
            try:
                move = board.parse_uci(text)
            except ValueError:
                move = chess.Move.null()
            if not move:  # parse_uci lets "0000" through
                raise ValueError(f"Illegal move: {text}")
            board.push(move)
            line.append(move)
        if board.is_game_over():
            return HumanEstimate(board.fen(), ())
        mover, opponent = (white_elo, black_elo) if board.turn == chess.WHITE else (black_elo, white_elo)
        found = self._model.predict(start, line, mover, opponent)
        likely_first = sorted(found.items(), key=lambda item: -item[1])
        return HumanEstimate(board.fen(), tuple(HumanMove(move.uci(), board.san(move), probability)
                                                for move, probability in likely_first))
