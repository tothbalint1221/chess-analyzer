from abc import ABC, abstractmethod

from chess_analyzer.domain import Opening


class UnknownOpeningError(KeyError):
    """There is no opening with the given id."""


class OpeningRepository(ABC):
    """Gives access to the openings. A new source (PostgreSQL, ...) is a new subclass."""

    @abstractmethod
    def all(self) -> list[Opening]:
        """Every opening, sorted by name."""

    @abstractmethod
    def get(self, opening_id: str) -> Opening:
        """The opening with this id. Raises UnknownOpeningError if there is none."""
