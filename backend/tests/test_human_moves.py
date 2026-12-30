import chess
import pytest
from fastapi.testclient import TestClient

from chess_analyzer.analysis import HumanMoveModel
from chess_analyzer.api.app import app
from chess_analyzer.services import HumanMoveService

START = chess.STARTING_FEN
REQUEST = {"start_fen": START, "moves": ["e2e4"], "white_elo": 1500, "black_elo": 1700}


class RecordingModel(HumanMoveModel):
    """Rates the moves by their place in the list, the last one highest, and remembers what it was asked."""

    def predict(self, start, moves, mover_elo, opponent_elo):
        self.asked = (start.fen(), [move.uci() for move in moves], mover_elo, opponent_elo)
        board = start.copy()
        for move in moves:
            board.push(move)
        legal = list(board.legal_moves)
        total = sum(range(1, len(legal) + 1))
        return {move: rank / total for rank, move in enumerate(legal, start=1)}


def test_lists_every_legal_move_and_gives_each_side_its_own_rating():
    model = RecordingModel()
    service = HumanMoveService(model)

    estimate = service.estimate(START, ["e2e4"], white_elo=1500, black_elo=1700)
    found = list(estimate.moves)
    assert estimate.fen.startswith("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b")
    assert model.asked == (START, ["e2e4"], 1700, 1500)  # Black is to move
    assert len(found) == 20 and {"e5", "Nf6"} <= {move.san for move in found}
    assert found == sorted(found, key=lambda move: -move.probability)

    service.estimate(START, [], white_elo=1500, black_elo=1700)
    assert model.asked[2:] == (1500, 1700)
    assert service.estimate(START, ["f2f3", "e7e5", "g2g4", "d8h4"], 1500, 1500).moves == ()  # mate


def test_api_reports_a_missing_model_and_bad_requests():
    client = TestClient(app)
    missing = client.post("/api/analysis/maia", json=REQUEST)
    assert (missing.status_code, missing.json()["reason"]) == (503, "no_maia")
    for wrong in ({"moves": ["e2e5"]}, {"moves": ["0000"]}, {"start_fen": "nonsense"}, {"white_elo": 9000}):
        assert client.post("/api/analysis/maia", json=REQUEST | wrong).status_code == 400


def test_maia_encoding_mirrors_black_and_pads_a_short_game():
    pytest.importorskip("onnxruntime")
    from chess_analyzer.analysis.maia_model import encode_board, encode_history, move_index

    board = chess.Board()
    after = chess.Board()
    after.push_uci("e2e4")
    history = encode_history(board, [chess.Move.from_uci("e2e4")])
    assert history.shape == (64, 96)
    assert (history[:, :12] == encode_board(board)).all() and (history[:, 72:84] == encode_board(board)).all()
    assert (history[:, 84:] == encode_board(after)).all()

    # The same move seen by both sides has one place; promotions follow the 64 x 64 plain moves.
    assert move_index(chess.Move.from_uci("e7e5"), chess.BLACK) == move_index(chess.Move.from_uci("e2e4"), chess.WHITE)
    assert move_index(chess.Move.from_uci("a7a8q"), chess.WHITE) == 4096
    assert move_index(chess.Move.from_uci("h2h1n"), chess.BLACK) == 4351
