from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt


class LineSummary(BaseModel):
    id: str
    name: str
    variation: str
    moves: int
    pgn: str


class OpeningSummary(BaseModel):
    id: str
    name: str
    lines: list[LineSummary]
    custom: bool = False


class LineDetail(LineSummary):
    uci: list[str]
    variation_ply: int


class OpeningDetail(BaseModel):
    id: str
    name: str
    lines: list[LineDetail]
    custom: bool = False


class StartRequest(BaseModel):
    opening_id: str
    line_id: str
    color: str
    depth: StrictInt
    start_ply: StrictInt = 0


class MoveRequest(BaseModel):
    move: str


class HintResponse(BaseModel):
    move: str | None


class TrainingState(BaseModel):
    fen: str
    bot_move: str | None
    done: bool


class StartResponse(TrainingState):
    session_id: str


class MoveResponse(TrainingState):
    correct: bool
    expected: str


class ProfileResponse(BaseModel):
    id: str
    name: str
    settings: dict[str, Any] | None
    favorites: list[str]


class LineStatsResponse(BaseModel):
    opening_id: str
    line_id: str
    color: str
    attempts: int
    clean: int
    streak: int
    best_streak: int
    checked: bool
    practice: int
    last_played: datetime


class StatsResponse(BaseModel):
    lines: list[LineStatsResponse]


class OpeningRequest(BaseModel):
    moves: list[str]


class RecognizedOpeningResponse(BaseModel):
    opening_id: str
    opening_name: str
    line_id: str
    line_name: str
    ply: int


class OpeningResponse(BaseModel):
    opening: RecognizedOpeningResponse | None


class EngineResponse(BaseModel):
    available: bool
    name: str | None


class EvaluateRequest(BaseModel):
    fen: str
    lines: StrictInt = 3
    depth: StrictInt = 10


class EngineLineResponse(BaseModel):
    score_cp: int | None
    mate: int | None
    moves: list[str]


class EvaluationResponse(BaseModel):
    fen: str
    depth: int
    lines: list[EngineLineResponse]


class HumanMovesRequest(BaseModel):
    start_fen: str
    moves: list[str] = Field(description="UCI moves from start_fen up to the position, without the move in question.")
    white_elo: StrictInt = Field(description="Lichess blitz scale; the model learned from about 600 to 2600.")
    black_elo: StrictInt


class HumanMoveResponse(BaseModel):
    uci: str
    san: str
    probability: float
    """From 0 to 1: how likely a person is to play it, not how good it is."""


class HumanMovesResponse(BaseModel):
    fen: str
    moves: list[HumanMoveResponse]
    """Every legal move, most likely first. Empty when the game is over."""


class RepertoireRequest(BaseModel):
    name: str
    lines: list[list[str]]
    """Each line: UCI moves from the start position."""


class RepertoireResponse(RepertoireRequest):
    id: str
    created_at: datetime
    updated_at: datetime


class MasterMoveResponse(BaseModel):
    uci: str
    san: str
    games: int
    white: int
    draws: int
    black: int


class MasterOpeningResponse(BaseModel):
    eco: str
    name: str


class MastersResponse(BaseModel):
    moves: list[MasterMoveResponse]
    """Most played first."""
    total: int
    opening: MasterOpeningResponse | None


class ImportRequest(BaseModel):
    source: Literal["chesscom", "lichess", "pgn"]
    username: str | None = None
    pgn: str | None = None
    time_classes: list[str] = ["rapid"]
    limit: StrictInt | None = 25
    """10, 25, 50, 100, or null for every game (at most 2000)."""
    opponent: str | None = Field(default=None, max_length=30)
    """Only games against this player; the limit counts matching games."""
    color: Literal["any", "white", "black"] = "any"
    """Only games the importing player played with this color. Not for a pasted PGN."""


class ReviewStatusResponse(BaseModel):
    status: Literal["queued", "running", "done", "failed"]
    progress: float


class GameSummaryResponse(BaseModel):
    id: str
    source: str
    url: str | None
    white: str
    black: str
    white_elo: int | None
    black_elo: int | None
    result: str
    played_at: datetime | None
    time_class: str | None
    user_color: str | None
    opening: str | None
    plies: int
    review: ReviewStatusResponse | None


class GameDetailResponse(GameSummaryResponse):
    start_fen: str
    moves: list[str]
    pgn: str
    clocks: list[float | None] | None = None
    """Seconds left on the mover's clock after each ply."""


class ImportResponse(BaseModel):
    imported: int
    skipped: int
    games: list[GameSummaryResponse]


class GameListResponse(BaseModel):
    games: list[GameSummaryResponse]
    total: int


class ReviewRequest(BaseModel):
    depth: StrictInt = 14
    rules: Literal["chesscom", "lichess"] = "chesscom"


class QueuedResponse(BaseModel):
    queued: int


class ScoreResponse(BaseModel):
    cp: int | None
    mate: int | None
    """0: the side to move is checkmated."""


class MotifResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    kind: Literal["threat", "fork", "pin", "hanging"]
    source: str = Field(alias="from")
    """The square the arrows start from."""
    targets: list[str] = Field(alias="to")


class IdeaResponse(BaseModel):
    kind: Literal["transposition"]
    better: str
    """The engine's move: the more accurate order."""
    reply: str | None
    """The engine's reply to the played order, when the opponent played another move."""
    completed: int
    """The ply where the plan was complete."""


class ReviewedMoveResponse(BaseModel):
    ply: int
    uci: str
    san: str
    before: ScoreResponse
    after: ScoreResponse
    best: str | None
    label: str
    motifs: list[MotifResponse] = []
    idea: IdeaResponse | None = None


class AccuracyResponse(BaseModel):
    white: float
    black: float


class ReviewResponse(BaseModel):
    status: Literal["queued", "running", "done", "failed"]
    progress: float
    depth: int
    rules: str
    moves: list[ReviewedMoveResponse]
    accuracy: AccuracyResponse | None


class LoadRequest(BaseModel):
    text: str
    """A PGN (the first game is read) or a FEN, at most 1 MB."""


class TreeMoveResponse(BaseModel):
    uci: str
    san: str
    comment: str | None
    variations: list[list["TreeMoveResponse"]]
    """Lines played instead of this move, each a list of moves like the main line."""


class LoadResponse(BaseModel):
    start_fen: str
    headers: dict[str, str]
    moves: list[TreeMoveResponse]
    """The main line."""
    has_more: bool


class PuzzleResponse(BaseModel):
    id: str
    fen: str
    """With opponent_first, before the opponent's move (moves[0] is that move, played for the player);
    without it, the player moves first."""
    moves: list[str]
    rating: int
    """0 outside Lichess and own games: those puzzles have no rating."""
    themes: list[str]
    source: Literal["lichess", "own", "polgar", "famous"]
    opponent_first: bool = True
    history_moves: list[str] = Field(default_factory=list, description="UCI moves up to fen, excluding moves[0].")


class PuzzleThemeResponse(BaseModel):
    key: str
    count: int
    attempts: int
    solved: int


class PuzzleThemesResponse(BaseModel):
    rating: int
    themes: list[PuzzleThemeResponse]


class NextPuzzleRequest(BaseModel):
    include: Literal["all", "failed", "mine"] = "all"
    rating_min: int = Field(default=0, ge=0, le=4000)
    rating_max: int = Field(default=4000, ge=0, le=4000)
    themes: list[str] = Field(default_factory=list, max_length=100)


class PuzzleAttemptRequest(BaseModel):
    solved: bool
    seconds: float = Field(ge=0)
    hinted: bool = False


class PuzzleAttemptResponse(BaseModel):
    rating_before: int
    rating_after: int
    delta: int


class PuzzleAttemptItem(BaseModel):
    id: int
    puzzle_id: str
    solved: bool
    delta: int
    rating_after: int
    at: datetime


class PuzzleAttemptsResponse(BaseModel):
    items: list[PuzzleAttemptItem]
    next: int | None


class WoodpeckerSetResponse(BaseModel):
    id: str
    version: int
    title: str
    size: int
    levels: dict[str, int]


class WoodpeckerStartRequest(BaseModel):
    set_id: str = Field(min_length=1, max_length=100)


class WoodpeckerRunResponse(BaseModel):
    id: int
    set_id: str
    set_version: int
    started_at: datetime
    finished_at: datetime | None
    end_reason: Literal["empty_cycle", "completed"] | None


class WoodpeckerCycleResponse(BaseModel):
    number: int
    planned_days: int
    started_at: datetime
    deadline: datetime
    finished_at: datetime | None
    total: int
    done: int
    solved: int
    """Reached and solved without a hint."""
    seconds: float


class WoodpeckerStateResponse(BaseModel):
    status: Literal["none", "solving", "resting", "finished"]
    run: WoodpeckerRunResponse | None
    cycle: WoodpeckerCycleResponse | None
    daily_target: int | None
    next_puzzle: PuzzleResponse | None


class WoodpeckerResultRequest(BaseModel):
    run_id: int
    cycle: int = Field(ge=1)
    puzzle_id: str = Field(min_length=1, max_length=100)
    solved: bool
    hinted: bool = False
    seconds: float = Field(ge=0)


class WoodpeckerResultResponse(BaseModel):
    duplicate: bool
    cycle: WoodpeckerCycleResponse | None
    next_puzzle: PuzzleResponse | None


class WoodpeckerCycleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


class WoodpeckerCycleStats(BaseModel):
    number: int
    started_at: datetime
    finished_at: datetime | None
    planned_days: int
    actual_days: int | None
    total: int
    done: int
    solved: int
    accuracy: float | None
    seconds: float
    avg_seconds: float | None


class WoodpeckerStatsResponse(BaseModel):
    cycles: list[WoodpeckerCycleStats]
