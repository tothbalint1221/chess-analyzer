from collections.abc import Callable
from typing import Any

from chess_analyzer.analysis import AnalysisTree
from chess_analyzer.games.ideas import Idea
from chess_analyzer.games.motifs import Motif

from chess_analyzer.domain import (
    Evaluation,
    Game,
    GameReview,
    HumanEstimate,
    LineStats,
    MastersPosition,
    MoveResult,
    Opening,
    Puzzle,
    PuzzleAttempt,
    PuzzleRating,
    RecognizedOpening,
    Repertoire,
)
from chess_analyzer.services import (
    AnalysisService,
    ExplorerService,
    GameService,
    HumanMoveService,
    ImportResult,
    ReviewService,
    ReviewState,
    OpeningService,
    Profile,
    ProfileService,
    PuzzleService,
    RepertoireService,
    ThemeScore,
    TrainingService,
    TrainingStart,
    CycleStats,
    WoodpeckerService,
    WoodpeckerState,
)
from chess_analyzer.domain.woodpecker import WoodpeckerSet


class GameApi:
    """The only thing the API layer calls. No logic here: every method hands off to a service."""

    def __init__(
        self,
        openings: OpeningService,
        training: TrainingService,
        profile: ProfileService,
        analysis: AnalysisService,
        repertoires: RepertoireService,
        explorer: ExplorerService,
        games: GameService,
        reviews: ReviewService,
        puzzles: PuzzleService,
        woodpecker: WoodpeckerService,
        human_moves: HumanMoveService,
        close_storage: Callable[[], None] = lambda: None,
    ) -> None:
        self._openings = openings
        self._training = training
        self._profile = profile
        self._analysis = analysis
        self._repertoires = repertoires
        self._explorer = explorer
        self._games = games
        self._reviews = reviews
        self._puzzles = puzzles
        self._woodpecker = woodpecker
        self._human_moves = human_moves
        self._close_storage = close_storage

    def openings(self) -> list[Opening]:
        return self._openings.all()

    def opening(self, opening_id: str) -> Opening:
        return self._openings.get(opening_id)

    def start_training(self, opening_id: str, line_id: str, color: str, depth: int, start_ply: int = 0) -> TrainingStart:
        return self._training.start(opening_id, line_id, color, depth, start_ply)

    def play_move(self, session_id: str, move: str) -> MoveResult:
        return self._training.move(session_id, move)

    def hint(self, session_id: str) -> str | None:
        return self._training.hint(session_id)

    def profile(self) -> Profile:
        return self._profile.profile()

    def save_settings(self, settings: dict[str, Any]) -> dict[str, Any]:
        return self._profile.save_settings(settings)

    def update_settings(self, changes: dict[str, Any]) -> dict[str, Any]:
        return self._profile.update_settings(changes)

    def add_favorite(self, key: str) -> None:
        self._profile.add_favorite(key)

    def remove_favorite(self, key: str) -> None:
        self._profile.remove_favorite(key)

    def stats(self) -> list[LineStats]:
        return self._profile.stats()

    def recognize_opening(self, moves: list[str]) -> RecognizedOpening | None:
        return self._analysis.opening(moves)

    def engine_name(self) -> str | None:
        return self._analysis.engine_name()

    def load_analysis(self, text: str) -> AnalysisTree:
        return self._analysis.load(text)

    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        return self._analysis.evaluate(fen, lines, depth)

    def estimate_human_moves(self, start_fen: str, moves: list[str], white_elo: int, black_elo: int) -> HumanEstimate:
        return self._human_moves.estimate(start_fen, moves, white_elo, black_elo)

    def masters(self, fen: str) -> MastersPosition:
        return self._explorer.masters(fen)

    def import_games(self, source: str, username: str | None, pgn: str | None, time_classes: list[str],
                     limit: int | None, opponent: str | None = None, color: str = "any") -> ImportResult:
        return self._games.import_games(source, username, pgn, time_classes, limit, opponent, color)

    def games(self, limit: int, offset: int) -> tuple[list[Game], int]:
        return self._games.games(limit, offset)

    def game(self, game_id: str) -> Game:
        return self._games.game(game_id)

    def review_states(self, games: list[Game]) -> dict[str, ReviewState]:
        return self._reviews.states(games)

    def request_review(self, game_id: str, depth: int, rules: str) -> ReviewState:
        return self._reviews.request(game_id, depth, rules)

    def request_all_reviews(self, depth: int, rules: str) -> int:
        return self._reviews.request_all(depth, rules)

    def review(self, game_id: str) -> GameReview:
        return self._reviews.review(game_id)

    def review_motifs(self, game_id: str) -> list[list[Motif]]:
        return self._reviews.motifs(game_id)

    def review_ideas(self, game_id: str) -> list[Idea | None]:
        return self._reviews.ideas(game_id)

    def repertoires(self) -> list[Repertoire]:
        return self._repertoires.all()

    def create_repertoire(self, name: str, lines: list[list[str]]) -> Repertoire:
        return self._repertoires.create(name, lines)

    def update_repertoire(self, repertoire_id: str, name: str, lines: list[list[str]]) -> Repertoire:
        return self._repertoires.update(repertoire_id, name, lines)

    def delete_repertoire(self, repertoire_id: str) -> None:
        self._repertoires.delete(repertoire_id)

    def puzzle_rating(self) -> PuzzleRating:
        return self._puzzles.rating()

    def puzzle_themes(self) -> list[ThemeScore]:
        return self._puzzles.themes()

    def next_puzzle(self, include: str, rating_min: int, rating_max: int, themes: list[str]) -> Puzzle:
        return self._puzzles.next(include, rating_min, rating_max, themes)

    def puzzle(self, puzzle_id: str) -> Puzzle:
        return self._puzzles.puzzle(puzzle_id)

    def add_puzzle_attempt(self, puzzle_id: str, solved: bool, seconds: float, hinted: bool) -> PuzzleAttempt:
        return self._puzzles.attempt(puzzle_id, solved, seconds, hinted)

    def puzzle_attempts(self, limit: int, before: int | None) -> list[PuzzleAttempt]:
        return self._puzzles.attempts(limit, before)

    def woodpecker_sets(self) -> list[WoodpeckerSet]:
        return self._woodpecker.sets()

    def start_woodpecker(self, set_id: str) -> WoodpeckerState:
        return self._woodpecker.start(set_id)

    def woodpecker_state(self) -> WoodpeckerState:
        return self._woodpecker.current()

    def add_woodpecker_result(self, run_id: int, cycle: int, puzzle_id: str, solved: bool, hinted: bool,
                              seconds: float) -> tuple[bool, WoodpeckerState]:
        return self._woodpecker.record(run_id, cycle, puzzle_id, solved, hinted, seconds)

    def next_woodpecker_cycle(self) -> WoodpeckerState:
        return self._woodpecker.next_cycle()

    def woodpecker_stats(self, run_id: int) -> list[CycleStats]:
        return self._woodpecker.stats(run_id)

    def close(self) -> None:
        """Frees the engine process and the network and database connections when the server stops.
        One part failing to close does not keep the others open; the first failure is raised at the end.
        The reviews go first, as their worker uses the database, which closes last."""
        failure: Exception | None = None
        for close in (self._reviews.close, self._analysis.close, self._explorer.close, self._games.close,
                      self._puzzles.close, self._close_storage):
            try:
                close()
            except Exception as error:
                failure = failure or error
        if failure is not None:
            raise failure
