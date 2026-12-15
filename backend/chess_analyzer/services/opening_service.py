from chess_analyzer.domain import Opening
from chess_analyzer.openings import OpeningRepository


class OpeningService:
    """Lists the openings. Keeps the facade from talking to the repository directly."""

    def __init__(self, repository: OpeningRepository) -> None:
        self._repository = repository

    def all(self) -> list[Opening]:
        return self._repository.all()

    def get(self, opening_id: str) -> Opening:
        return self._repository.get(opening_id)
