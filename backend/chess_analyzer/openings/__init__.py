"""Where openings come from. Code depends on OpeningRepository, not on a concrete source."""

from chess_analyzer.openings.json_repository import JsonOpeningRepository
from chess_analyzer.openings.lichess_tsv_repository import LichessTsvOpeningRepository
from chess_analyzer.openings.repository import OpeningRepository, UnknownOpeningError

__all__ = ["JsonOpeningRepository", "LichessTsvOpeningRepository", "OpeningRepository", "UnknownOpeningError"]
