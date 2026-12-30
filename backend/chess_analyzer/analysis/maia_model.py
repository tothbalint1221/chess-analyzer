"""Maia-3 through ONNX Runtime. Import this only when the model is used: it needs requirements-maia.txt."""

import threading
from collections import deque
from collections.abc import Sequence
from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from chess_analyzer.analysis.human_model import HumanModelUnavailableError, HumanMoveModel

HISTORY = 8
"""The model sees this many positions, the current one last."""
THREADS = 2
"""Leaves the processor to Stockfish; one position takes milliseconds anyway."""
PROMOTIONS = (chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT)


def encode_board(board: chess.Board) -> np.ndarray:
    """64 squares x 12 piece kinds, the side to move first. Always seen from the side to move, as White."""
    if board.turn == chess.BLACK:
        board = board.mirror()
    squares = np.zeros((64, 12), np.float32)
    for square, piece in board.piece_map().items():
        squares[square, piece.piece_type - 1 + (0 if piece.color == chess.WHITE else 6)] = 1
    return squares


def encode_history(start: chess.Board, moves: Sequence[chess.Move]) -> np.ndarray:
    """The last positions side by side, oldest first. A short game repeats its first position."""
    board = start.copy(stack=False)
    first_kept = len(moves) - HISTORY + 1
    positions = deque([encode_board(board)] if first_kept <= 0 else [], maxlen=HISTORY)
    for ply, move in enumerate(moves, start=1):
        board.push(move)
        if ply >= first_kept:
            positions.append(encode_board(board))
    while len(positions) < HISTORY:
        positions.appendleft(positions[0])
    return np.concatenate(positions, axis=1)


def move_index(move: chess.Move, turn: chess.Color) -> int:
    """The place of a move in the model's output: 64 x 64 from-to pairs, then the promotions by files."""
    start, end = move.from_square, move.to_square
    if turn == chess.BLACK:
        start, end = chess.square_mirror(start), chess.square_mirror(end)
    if move.promotion is None:
        return start * 64 + end
    files = chess.square_file(start) * 8 + chess.square_file(end)
    return 64 * 64 + files * len(PROMOTIONS) + PROMOTIONS.index(move.promotion)


class MaiaModel(HumanMoveModel):
    """Loads the file on the first request and keeps it: about 100 MB of memory, no separate process."""

    def __init__(self, path: Path) -> None:
        self._path = path
        self._session: ort.InferenceSession | None = None
        self._load_lock = threading.Lock()  # only loading needs it, a loaded session can serve several threads

    def predict(self, start: chess.Board, moves: Sequence[chess.Move], mover_elo: int,
                opponent_elo: int) -> dict[chess.Move, float]:
        board = start.copy(stack=False)
        for move in moves:
            board.push(move)
        legal = list(board.legal_moves)
        [policy] = self._loaded().run(["policy"], {
            "tokens": encode_history(start, moves)[np.newaxis],
            "elo_self": np.array([mover_elo], np.float32),
            "elo_oppo": np.array([opponent_elo], np.float32),
        })
        scores = policy[0][[move_index(move, board.turn) for move in legal]].astype(np.float64)
        weights = np.exp(scores - scores.max())
        return dict(zip(legal, (weights / weights.sum()).tolist()))

    def _loaded(self) -> ort.InferenceSession:
        with self._load_lock:
            if self._session is None:
                options = ort.SessionOptions()
                options.intra_op_num_threads = THREADS
                options.add_session_config_entry("session.intra_op.allow_spinning", "0")  # idle threads sleep
                try:
                    self._session = ort.InferenceSession(str(self._path), options, providers=["CPUExecutionProvider"])
                except Exception as error:  # ONNX Runtime has its own error types for a missing or damaged file
                    raise HumanModelUnavailableError("The human move model could not be loaded") from error
            return self._session
