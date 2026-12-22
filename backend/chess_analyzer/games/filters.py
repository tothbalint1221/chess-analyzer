from dataclasses import dataclass

from chess_analyzer.domain import Game

ANY = "any"
COLORS = (ANY, "white", "black")


@dataclass(frozen=True)
class GameFilter:
    """Which games of a player to import. Applied before the limit, so "latest 10" means the latest
    10 that match. Names compare without case."""

    opponent: str | None = None
    color: str = ANY
    """The importing player's color: any, white or black."""

    def __post_init__(self) -> None:
        if self.color not in COLORS:
            raise ValueError(f"Color must be one of: {', '.join(COLORS)}")

    def matches(self, game: Game) -> bool:
        if self.color != ANY and game.user_color != self.color:
            return False
        if self.opponent:
            if game.user_color == "white":
                names = [game.black]
            elif game.user_color == "black":
                names = [game.white]
            else:  # a pasted PGN: no known player, either side may be the opponent
                names = [game.white, game.black]
            return self.opponent.lower() in (name.lower() for name in names)
        return True
