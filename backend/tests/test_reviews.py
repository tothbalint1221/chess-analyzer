import time
from datetime import timedelta

import chess
from fastapi.testclient import TestClient

from chess_analyzer.analysis import Engine, OpeningRecognizer
from chess_analyzer.api.app import app
from chess_analyzer.domain import EngineLine, Evaluation, GameReview, ReviewedMove, Score
from chess_analyzer.games import read_games
from chess_analyzer.games.ideas import Idea, ideas
from chess_analyzer.games.labels import LABEL_RULES, MoveContext
from chess_analyzer.games.pgn import build_game
from chess_analyzer.openings import LichessTsvOpeningRepository
from chess_analyzer.services import ReviewService
from chess_analyzer.storage import InMemoryProfileStore
from chess_analyzer.storage.profile_store import move_from_json
from tests.test_games import NOW, SCHOLAR

VALUES = {chess.PAWN: 100, chess.KNIGHT: 300, chess.BISHOP: 300, chess.ROOK: 500, chess.QUEEN: 900, chess.KING: 0}


class MaterialEngine(Engine):
    """Counts material and calls the first legal move best: enough to drive a review without Stockfish."""

    calls = 0

    @property
    def name(self) -> str | None:
        return "Material"

    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        MaterialEngine.calls += 1
        board = chess.Board(fen)
        cp = sum(VALUES[piece.piece_type] * (1 if piece.color else -1) for piece in board.piece_map().values())
        moves = list(board.legal_moves)[:lines]
        return Evaluation(fen, depth, tuple(EngineLine(cp, None, (move.uci(),)) for move in moves))

    def close(self) -> None:
        pass


def wait_until_done(service: ReviewService, game_id: str):
    for _ in range(200):
        review = service.review(game_id)
        if review.status == "done":
            return review
        time.sleep(0.02)
    raise AssertionError("the review did not finish")


def label(rules: str, *played) -> str:
    return LABEL_RULES[rules].label(MoveContext(*played))


def test_labels_follow_the_rules():
    board = chess.Board()
    e4 = chess.Move.from_uci("e2e4")
    even, lost = Score(20, None), Score(-400, None)
    assert label("chesscom", board, e4, even, even, "e2e4", None, False, False) == "best"
    assert label("chesscom", board, e4, even, lost, "d2d4", None, False, False) == "blunder"
    assert label("lichess", board, e4, even, Score(-120, None), "d2d4", None, False, False) == "mistake"
    assert label("chesscom", board, e4, even, lost, "d2d4", None, True, False) == "book"
    assert label("chesscom", board, e4, Score(300, None), Score(150, None), "d2d4", None, False, True) == "miss"


def test_the_engines_first_choice_stays_brilliant_when_two_searches_differ_a_little():
    # 32.Qxf7 from a reviewed game: the queen can be taken, but then the back rank falls.
    board = chess.Board("5r1k/p2Q1rpp/1p6/4R3/6P1/P1PP3q/6n1/2KR4 w - - 5 32")
    sacrifice, quiet = chess.Move.from_uci("d7f7"), chess.Move.from_uci("c1b2")
    for before, after in ((638, 564), (569, 611)):  # the scores of two reviews at depth 10
        scores = Score(before, None), Score(after, None)
        assert label("chesscom", board, sacrifice, *scores, "d7f7", None, False, True) == "brilliant"
        assert label("chesscom", board, quiet, *scores, "c1b2", None, False, True) == "best"
    # The same drop with another first choice is a real loss, so the sacrifice is not brilliant.
    assert label("chesscom", board, sacrifice, Score(638, None), Score(564, None), "d7d8", None, False, True) == "good"
    assert label("lichess", board, sacrifice, Score(638, None), Score(564, None), "d7f7", None, False, True) == "best"


def test_review_runs_in_the_background_and_continues_after_a_restart():
    store = InMemoryProfileStore()
    game = build_game(read_games(SCHOLAR)[0], "pgn", "scholar", NOW)
    store.add_games([game])
    recognizer = OpeningRecognizer(LichessTsvOpeningRepository())
    service = ReviewService(store, store, MaterialEngine(), recognizer)

    state = service.request(game.id, 10, "chesscom")
    assert state.status in ("queued", "running")
    review = wait_until_done(service, game.id)
    service.close()

    assert [move.ply for move in review.moves] == list(range(1, game.plies + 1))
    assert review.moves[0].label == "book" and review.moves[-1].after == Score(None, 0)
    assert review.accuracy is not None and 0 <= review.accuracy[0] <= 100
    assert service.states([game])[game.id].progress == 1.0
    # 2.Qh5 pins f7 to the king; 2...Nf6 forks the queen and the loose e4 pawn.
    found = service.motifs(game.id)
    assert [(motif.kind, motif.targets) for motif in found[4]] == [("pin", ("f7", "e8"))]
    assert [(motif.kind, motif.source, motif.targets) for motif in found[5]] == [("fork", "f6", ("e4", "h5"))]

    # A review that was queued when the server stopped starts again on the next start.
    store.save_review(type(review)(game.id, "queued", 8, "lichess", review.moves[:3], None, NOW))
    calls = MaterialEngine.calls
    again = ReviewService(store, store, MaterialEngine(), recognizer)
    resumed = wait_until_done(again, game.id)
    again.close()
    assert resumed.rules == "lichess" and len(resumed.moves) == game.plies
    assert MaterialEngine.calls - calls <= game.plies - 3 + 1  # the first three plies were not analysed again


def test_review_endpoints_without_an_engine():
    client = TestClient(app)
    [game] = client.post("/api/games/import", json={"source": "pgn", "pgn": SCHOLAR}).json()["games"]
    assert client.get(f"/api/games/{game['id']}/review").status_code == 404
    response = client.post(f"/api/games/{game['id']}/review", json={"depth": 12})
    assert response.status_code == 503 and response.json()["reason"] == "no_engine"
    assert client.post(f"/api/games/{game['id']}/review", json={"depth": 3}).status_code == 422


def test_a_transposition_is_proven_on_the_board():
    def reviewed(ply: int, uci: str, best: str | None) -> ReviewedMove:
        return ReviewedMove(ply, uci, uci, Score(0, None), Score(0, None), best, "good")

    # 1.e4 e5 2.d4 reaches the engine's 1.d4 e5 2.e4.
    moves = [reviewed(1, "e2e4", "d2d4"), reviewed(2, "e7e5", "d7d5"), reviewed(3, "d2d4", "g1f3")]
    found = ideas(chess.STARTING_FEN, moves)
    assert found[0] == Idea("transposition", "d2d4", "d7d5", 3) and found[1:] == [None, None]
    # 1.e4 d5 2.Nf3 is the engine's 1.Nf3 d5 2.e4. After 1.e4 f6 2.d4 the engine's move never came.
    moves = [reviewed(1, "e2e4", "g1f3"), reviewed(2, "d7d5", None), reviewed(3, "g1f3", None)]
    assert ideas(chess.STARTING_FEN, moves)[0] == Idea("transposition", "g1f3", None, 3)
    moves[1] = reviewed(2, "f7f6", None)
    moves[2] = reviewed(3, "d2d4", None)
    assert ideas(chess.STARTING_FEN, moves)[0] is None


def test_two_servers_never_review_the_same_game():
    store = InMemoryProfileStore()
    game = build_game(read_games(SCHOLAR)[0], "pgn", "scholar", NOW)
    store.add_games([game])
    queued = GameReview(game.id, "queued", 10, "chesscom", (), None, NOW)
    store.save_review(queued)
    lease = timedelta(minutes=5)

    assert store.claim_review("dorm", lease) == game.id
    assert store.claim_review("home", lease) is None  # held by the other computer
    assert store.claim_review("home", timedelta(0)) == game.id  # the hold ran out: taken over
    assert not store.save_claimed(queued, "dorm")  # the first one notices and stops
    # Asking for the review again takes it back by hand.
    store.reclaim_review(game.id, "dorm")
    assert store.save_claimed(queued, "dorm") and not store.save_claimed(queued, "home")
    # A review saved by a newer version with an unknown field still opens.
    saved = {"ply": 1, "uci": "e2e4", "san": "e4", "before": {"cp": 0, "mate": None},
             "after": {"cp": 0, "mate": None}, "best": "e2e4", "label": "book", "maia": 0.4}
    assert move_from_json(saved).label == "book"
