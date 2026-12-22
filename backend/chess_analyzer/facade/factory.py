import os
from pathlib import Path

from chess_analyzer.analysis import Engine, OpeningRecognizer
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


def create_profile_store() -> ProfileStore:
    """PostgreSQL when DATABASE_URL is set (Docker), otherwise a local JSON file (plain uvicorn).
    PROFILE_FILE moves the JSON file, e.g. for tests."""
    url = os.environ.get("DATABASE_URL")
    if url:
        from chess_analyzer.storage.postgres_store import PostgresProfileStore  # needs psycopg only here

        return PostgresProfileStore(url)
    path = os.environ.get("PROFILE_FILE")
    return JsonFileProfileStore(Path(path)) if path else JsonFileProfileStore()


def create_game_api(
    store: ProfileStore | None = None,
    engine: Engine | None = None,
    explorer: MastersExplorer | None = None,
    sources: dict[str, GameSource] | None = None,
    review_engine: Engine | None = None,
    lichess_puzzles: LichessPuzzles | None = None,
) -> GameApi:
    """Builds the GameApi with today's parts. A new part (explorer bot, accounts, ...) is a change here only."""
    catalog = LichessTsvOpeningRepository()
    store = store or create_profile_store()
    recognizer = OpeningRecognizer(catalog)  # names positions from the catalog only, never from a repertoire
    openings = CompositeOpeningRepository(catalog, RepertoireOpeningRepository(store, recognizer))
    return GameApi(
        OpeningService(openings),
        TrainingService(openings, BookBot(), store),
        ProfileService(store),
        AnalysisService(recognizer, engine or create_engine()),
        RepertoireService(store, store),
        ExplorerService(explorer or create_masters_explorer()),
        GameService(store, sources or {"chesscom": ChessComSource(), "lichess": LichessSource(find_token())},
                    recognizer),
        # Its own engine process: a game review must not stop the analysis page's engine, or the other way round.
        ReviewService(store, store, review_engine or create_engine(), recognizer),
        PuzzleService(store, lichess_puzzles or LichessPuzzles()),
        WoodpeckerService(store, store, HalvingSchedule()),
    )
