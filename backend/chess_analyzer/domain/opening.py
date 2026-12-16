from dataclasses import dataclass

from chess_analyzer.domain.line import Line


class UnknownLineError(KeyError):
    """The opening has no line with the given id."""


@dataclass(frozen=True)
class Opening:
    """A named opening with its lines, for example the French Defense."""

    id: str
    name: str
    lines: tuple[Line, ...]
    custom: bool = False
    """True for the player's own repertoire, False for the catalog."""

    def __post_init__(self) -> None:
        if not self.id:
            raise ValueError("Opening id must not be empty")
        if not self.lines:
            raise ValueError(f"Opening '{self.id}' has no lines")
        object.__setattr__(self, "lines", tuple(self.lines))
        ids = [line.id for line in self.lines]
        if len(ids) != len(set(ids)):
            raise ValueError(f"Opening '{self.id}' has two lines with the same id")

    def line(self, line_id: str) -> Line:
        for line in self.lines:
            if line.id == line_id:
                return line
        raise UnknownLineError(f"Opening '{self.id}' has no line '{line_id}'")

    def variation_plies(self) -> dict[str, int]:
        """For each variation: how many moves all of its lines share from the start."""
        shared: dict[str, tuple[str, ...]] = {}
        for line in self.lines:
            prefix = shared.get(line.variation, line.moves)
            length = 0
            while length < min(len(prefix), len(line.moves)) and prefix[length] == line.moves[length]:
                length += 1
            shared[line.variation] = prefix[:length]
        return {variation: len(prefix) for variation, prefix in shared.items()}
