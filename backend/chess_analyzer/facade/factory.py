from chess_analyzer.facade.game_api import GameApi
from chess_analyzer.openings import LichessTsvOpeningRepository
from chess_analyzer.services import OpeningService, TrainingService
from chess_analyzer.training import BookBot


def create_game_api() -> GameApi:
    """Builds the GameApi with today's parts. A new part (PostgreSQL, explorer bot, ...) is a change here only."""
    repository = LichessTsvOpeningRepository()
    return GameApi(OpeningService(repository), TrainingService(repository, BookBot()))
