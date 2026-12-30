import os
from contextlib import ExitStack
from pathlib import Path

from chess_analyzer.analysis import Engine, HumanMoveModel, NoHumanModel, OpeningRecognizer
from chess_analyzer.analysis.stockfish_engine import create_engine
from chess_analyzer.explorer import MastersExplorer
from chess_analyzer.explorer.lichess_masters import create_masters_explorer, find_token
from chess_analyzer.facade.game_api import GameApi
from chess_analyzer.games import ChessComSource, GameSource, LichessSource
from chess_analyzer.openings import LichessTsvOpeningRepository
from chess_analyzer.puzzles.lichess_puzzles import LichessPuzzles
from chess_analyzer.openings.repertoire_repository import CompositeOpeningRepository, RepertoireOpeningRepository
from chess_analyzer.services import (
    AnalysisService,
    ExplorerService,
    GameService,
    HumanMoveService,
    OpeningService,
    ProfileService,
    PuzzleService,
    RepertoireService,
    ReviewService,
    TrainingService,
    WoodpeckerService,
)
from chess_analyzer.storage import JsonFileProfileStore, ProfileStore
from chess_analyzer.training import BookBot
from chess_analyzer.woodpecker import HalvingSchedule

LOCAL_MAIA = Path(__file__).resolve().parents[2] / ".local" / "maia" / "maia3-5m.onnx"


def create_profile_store() -> ProfileStore:
    """PostgreSQL when DATABASE_URL is set (Docker), otherwise a local JSON file (plain uvicorn).
    PROFILE_FILE moves the JSON file, e.g. for tests."""
    url = os.environ.get("DATABASE_URL")
    if url:
        from chess_analyzer.storage.postgres_store import PostgresProfileStore  # needs psycopg only here

        return PostgresProfileStore(url)
    path = os.environ.get("PROFILE_FILE")
    return JsonFileProfileStore(Path(path)) if path else JsonFileProfileStore()


def create_human_model() -> HumanMoveModel:
    """Maia when its file (MAIA_PATH, otherwise backend/.local/maia) and requirements-maia.txt are both there.
    MAIA_PATH set to an empty value means: no Maia (the tests use this)."""
    configured = os.environ.get("MAIA_PATH")
    path = LOCAL_MAIA if configured is None else Path(configured)
    if not path.is_file():
        return NoHumanModel()
    try:
        from chess_analyzer.analysis.maia_model import MaiaModel  # needs onnxruntime and numpy only here
    except ImportError:
        return NoHumanModel()
    return MaiaModel(path)


def create_game_api(
    store: ProfileStore | None = None,
    engine: Engine | None = None,
    explorer: MastersExplorer | None = None,
    sources: dict[str, GameSource] | None = None,
    review_engine: Engine | None = None,
    lichess_puzzles: LichessPuzzles | None = None,
    human_model: HumanMoveModel | None = None,
) -> GameApi:
    """Builds the GameApi with today's parts. A new part (explorer bot, accounts, ...) is a change here only.
    If building fails halfway, everything this function opened is closed again. What the caller passed
    in stays the caller's to close, except a review engine already handed to the review worker."""
    with ExitStack() as opened:
        catalog = LichessTsvOpeningRepository()
        if store is None:
            store = create_profile_store()
            opened.callback(store.close)
        recognizer = OpeningRecognizer(catalog)  # names positions from the catalog only, never from a repertoire
        openings = CompositeOpeningRepository(catalog, RepertoireOpeningRepository(store, recognizer))
        if engine is None:
            engine = create_engine()
            opened.callback(engine.close)
        if explorer is None:
            explorer = create_masters_explorer()
            opened.callback(explorer.close)
        if sources is None:
            chesscom = ChessComSource()
            opened.callback(chesscom.close)
            lichess = LichessSource(find_token())
            opened.callback(lichess.close)
            sources = {"chesscom": chesscom, "lichess": lichess}
        if lichess_puzzles is None:
            lichess_puzzles = LichessPuzzles()
            opened.callback(lichess_puzzles.close)
        # Until the worker takes ownership, only clean up engines created here.
        with ExitStack() as pending:
            if review_engine is None:
                review_engine = create_engine()
                pending.callback(review_engine.close)
            reviews = ReviewService(store, store, review_engine, recognizer)
            opened.callback(reviews.close)
            pending.pop_all()
        api = GameApi(
            OpeningService(openings),
            TrainingService(openings, BookBot(), store),
            ProfileService(store, store, store),
            AnalysisService(recognizer, engine),
            RepertoireService(store, store),
            ExplorerService(explorer),
            GameService(store, sources, recognizer),
            reviews,
            PuzzleService(store, lichess_puzzles),
            WoodpeckerService(store, store, HalvingSchedule()),
            HumanMoveService(human_model or create_human_model()),
            close_storage=store.close,
        )
        opened.pop_all()  # built: from now on GameApi.close frees them
        return api
