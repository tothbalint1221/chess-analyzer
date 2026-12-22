from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from chess_analyzer.analysis import AnalysisSupersededError, EngineUnavailableError, InvalidPgnError, TreeMove
from chess_analyzer.api.models import (
    EngineLineResponse,
    EngineResponse,
    EvaluateRequest,
    EvaluationResponse,
    GameDetailResponse,
    GameListResponse,
    GameSummaryResponse,
    HintResponse,
    IdeaResponse,
    ImportRequest,
    ImportResponse,
    LoadRequest,
    LoadResponse,
    MotifResponse,
    QueuedResponse,
    LineStatsResponse,
    LineDetail,
    MasterMoveResponse,
    MasterOpeningResponse,
    MastersResponse,
    LineSummary,
    MoveRequest,
    MoveResponse,
    NextPuzzleRequest,
    OpeningDetail,
    OpeningRequest,
    OpeningResponse,
    OpeningSummary,
    ProfileResponse,
    PuzzleAttemptItem,
    PuzzleAttemptRequest,
    PuzzleAttemptResponse,
    PuzzleAttemptsResponse,
    PuzzleResponse,
    PuzzleThemeResponse,
    PuzzleThemesResponse,
    RecognizedOpeningResponse,
    RepertoireRequest,
    RepertoireResponse,
    ReviewRequest,
    ReviewResponse,
    ReviewStatusResponse,
    ReviewedMoveResponse,
    StartRequest,
    StartResponse,
    StatsResponse,
    TreeMoveResponse,
    WoodpeckerCycleRequest,
    WoodpeckerCycleResponse,
    WoodpeckerCycleStats,
    WoodpeckerResultRequest,
    WoodpeckerResultResponse,
    WoodpeckerRunResponse,
    WoodpeckerSetResponse,
    WoodpeckerStartRequest,
    WoodpeckerStateResponse,
    WoodpeckerStatsResponse,
)
from chess_analyzer.domain import Game, Puzzle, Repertoire, UnknownLineError
from chess_analyzer.explorer import ExplorerUnavailableError
from chess_analyzer.games import GameSourceUnavailableError, UnknownPlayerError
from chess_analyzer.facade import create_game_api
from chess_analyzer.openings import UnknownOpeningError
from chess_analyzer.services import (
    InvalidGameRequestError,
    InvalidRepertoireError,
    ReviewState,
    ReviewUnavailableError,
    UnknownGameError,
    UnknownPuzzleError,
    UnknownRepertoireError,
    UnknownReviewError,
    UnknownSessionError,
    UnknownWoodpeckerError,
    WoodpeckerConflictError,
    WoodpeckerState,
)
from chess_analyzer.services.woodpecker_service import CycleProgress


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    game.close()  # stop the engine process and close database connections with the server


app = FastAPI(title="Chess Analyzer", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)  # the opening list is ~600 KB, ~100 KB compressed
game = create_game_api()


@app.exception_handler(UnknownOpeningError)
@app.exception_handler(UnknownLineError)
@app.exception_handler(UnknownSessionError)
@app.exception_handler(UnknownRepertoireError)
@app.exception_handler(UnknownGameError)
@app.exception_handler(UnknownPlayerError)
@app.exception_handler(UnknownReviewError)
@app.exception_handler(UnknownPuzzleError)
@app.exception_handler(UnknownWoodpeckerError)
async def not_found(request: Request, error: KeyError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": error.args[0]})


@app.exception_handler(EngineUnavailableError)
async def engine_unavailable(request: Request, error: EngineUnavailableError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": str(error)})


@app.exception_handler(ExplorerUnavailableError)
@app.exception_handler(GameSourceUnavailableError)
@app.exception_handler(ReviewUnavailableError)
async def unavailable(
    request: Request, error: ExplorerUnavailableError | GameSourceUnavailableError | ReviewUnavailableError
) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": str(error), "reason": error.reason})


@app.exception_handler(AnalysisSupersededError)
@app.exception_handler(WoodpeckerConflictError)
async def superseded(request: Request, error: AnalysisSupersededError) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(error)})


@app.exception_handler(InvalidRepertoireError)
@app.exception_handler(InvalidGameRequestError)
@app.exception_handler(InvalidPgnError)
async def unprocessable(request: Request, error: ValueError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(error)})


@app.exception_handler(ValueError)
async def bad_request(request: Request, error: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(error)})


@app.get("/api/openings")
async def openings() -> list[OpeningSummary]:
    return [
        OpeningSummary(
            id=opening.id,
            name=opening.name,
            lines=[
                LineSummary(
                    id=line.id, name=line.name, variation=line.variation, moves=line.move_count, pgn=line.pgn
                )
                for line in opening.lines
            ],
            custom=opening.custom,
        )
        for opening in game.openings()
    ]


@app.get("/api/openings/{opening_id}")
async def opening_detail(opening_id: str) -> OpeningDetail:
    opening = game.opening(opening_id)
    shared = opening.variation_plies()
    return OpeningDetail(
        id=opening.id,
        name=opening.name,
        lines=[
            LineDetail(
                id=line.id,
                name=line.name,
                variation=line.variation,
                moves=line.move_count,
                pgn=line.pgn,
                uci=list(line.moves),
                variation_ply=shared[line.variation],
            )
            for line in opening.lines
        ],
        custom=opening.custom,
    )


@app.post("/api/training", response_model=StartResponse)
async def start_training(body: StartRequest):
    return game.start_training(body.opening_id, body.line_id, body.color, body.depth, body.start_ply)


@app.get("/api/training/{session_id}/hint")
async def hint(session_id: str) -> HintResponse:
    return HintResponse(move=game.hint(session_id))


@app.post("/api/training/{session_id}/move", response_model=MoveResponse)
async def play_move(session_id: str, body: MoveRequest):
    return game.play_move(session_id, body.move)


@app.get("/api/profile")
async def profile() -> ProfileResponse:
    return ProfileResponse(**asdict(game.profile()))


@app.put("/api/profile/settings")
async def save_settings(settings: dict[str, Any]) -> dict[str, Any]:
    return game.save_settings(settings)


@app.put("/api/profile/favorites/{key:path}", status_code=204)
async def add_favorite(key: str) -> Response:
    game.add_favorite(key)
    return Response(status_code=204)


@app.delete("/api/profile/favorites/{key:path}", status_code=204)
async def remove_favorite(key: str) -> Response:
    game.remove_favorite(key)
    return Response(status_code=204)


@app.get("/api/stats")
async def stats() -> StatsResponse:
    return StatsResponse(
        lines=[LineStatsResponse(**asdict(line), checked=line.checked) for line in game.stats()]
    )


@app.post("/api/analysis/opening")
async def recognize_opening(body: OpeningRequest) -> OpeningResponse:
    opening = game.recognize_opening(body.moves)
    return OpeningResponse(opening=RecognizedOpeningResponse(**asdict(opening)) if opening else None)


@app.get("/api/analysis/engine")
async def engine() -> EngineResponse:
    name = game.engine_name()
    return EngineResponse(available=name is not None, name=name)


def tree_move_response(move: TreeMove) -> TreeMoveResponse:
    return TreeMoveResponse(
        uci=move.uci, san=move.san, comment=move.comment,
        variations=[[tree_move_response(item) for item in variation] for variation in move.variations],
    )


@app.post("/api/analysis/pgn")
async def load_analysis(body: LoadRequest) -> LoadResponse:
    tree = game.load_analysis(body.text)
    return LoadResponse(start_fen=tree.start_fen, headers=tree.headers,
                        moves=[tree_move_response(move) for move in tree.moves], has_more=tree.has_more)


@app.post("/api/analysis/evaluate")
def evaluate(body: EvaluateRequest) -> EvaluationResponse:
    # A plain def: FastAPI runs it in a worker thread, so a newer request can stop this one.
    evaluation = game.evaluate(body.fen, body.lines, body.depth)
    return EvaluationResponse(
        fen=evaluation.fen,
        depth=evaluation.depth,
        lines=[EngineLineResponse(score_cp=line.score_cp, mate=line.mate, moves=list(line.moves)) for line in evaluation.lines],
    )


@app.get("/api/explorer/masters")
def masters(fen: str) -> MastersResponse:
    # A plain def: FastAPI runs it in a worker thread while Lichess answers.
    position = game.masters(fen)
    return MastersResponse(
        moves=[MasterMoveResponse(**asdict(move)) for move in position.moves],
        total=position.total,
        opening=MasterOpeningResponse(**asdict(position.opening)) if position.opening else None,
    )


def game_fields(game: Game, state: ReviewState | None) -> dict[str, Any]:
    return dict(
        id=game.id, source=game.source, url=game.url, white=game.white, black=game.black,
        white_elo=game.white_elo, black_elo=game.black_elo, result=game.result, played_at=game.played_at,
        time_class=game.time_class, user_color=game.user_color, opening=game.opening, plies=game.plies,
        review=ReviewStatusResponse(status=state.status, progress=round(state.progress, 3)) if state else None,
    )


@app.post("/api/games/import")
def import_games(body: ImportRequest) -> ImportResponse:
    # A plain def: FastAPI runs it in a worker thread while the site answers.
    result = game.import_games(body.source, body.username, body.pgn, body.time_classes, body.limit,
                               body.opponent, body.color)
    return ImportResponse(imported=result.imported, skipped=result.skipped, games=summaries(result.games))


@app.get("/api/games")
def games(limit: int = 50, offset: int = 0) -> GameListResponse:
    items, total = game.games(limit, offset)
    return GameListResponse(games=summaries(items), total=total)


@app.get("/api/games/{game_id}")
def game_detail(game_id: str) -> GameDetailResponse:
    item = game.game(game_id)
    return GameDetailResponse(**game_fields(item, game.review_states([item]).get(item.id)),
                              start_fen=item.start_fen, moves=list(item.moves), pgn=item.pgn,
                              clocks=list(item.clocks) if item.clocks else None)


@app.post("/api/games/review", status_code=202)
def review_all_games(body: ReviewRequest) -> QueuedResponse:
    return QueuedResponse(queued=game.request_all_reviews(body.depth, body.rules))


@app.post("/api/games/{game_id}/review", status_code=202)
def review_game(game_id: str, body: ReviewRequest) -> ReviewStatusResponse:
    state = game.request_review(game_id, body.depth, body.rules)
    return ReviewStatusResponse(status=state.status, progress=round(state.progress, 3))


@app.get("/api/games/{game_id}/review")
def game_review(game_id: str) -> ReviewResponse:
    review = game.review(game_id)
    state = game.review_states([game.game(game_id)])[game_id]
    found = game.review_motifs(game_id)
    ideas = game.review_ideas(game_id)
    return ReviewResponse(
        status=review.status, progress=round(state.progress, 3), depth=review.depth, rules=review.rules,
        moves=[
            ReviewedMoveResponse(**asdict(move), motifs=[
                MotifResponse(kind=motif.kind, source=motif.source, targets=list(motif.targets))
                for motif in (found[index] if index < len(found) else [])
            ], idea=IdeaResponse(**asdict(ideas[index])) if index < len(ideas) and ideas[index] else None)
            for index, move in enumerate(review.moves)
        ],
        accuracy={"white": review.accuracy[0], "black": review.accuracy[1]} if review.accuracy else None,
    )


def summaries(items: list[Game]) -> list[GameSummaryResponse]:
    states = game.review_states(items)
    return [GameSummaryResponse(**game_fields(item, states.get(item.id))) for item in items]


def repertoire_response(repertoire: Repertoire) -> RepertoireResponse:
    return RepertoireResponse(
        id=repertoire.id,
        name=repertoire.name,
        lines=[list(line) for line in repertoire.lines],
        created_at=repertoire.created_at,
        updated_at=repertoire.updated_at,
    )


@app.get("/api/repertoires")
async def repertoires() -> list[RepertoireResponse]:
    return [repertoire_response(repertoire) for repertoire in game.repertoires()]


@app.post("/api/repertoires", status_code=201)
async def create_repertoire(body: RepertoireRequest) -> RepertoireResponse:
    return repertoire_response(game.create_repertoire(body.name, body.lines))


@app.put("/api/repertoires/{repertoire_id}")
async def update_repertoire(repertoire_id: str, body: RepertoireRequest) -> RepertoireResponse:
    return repertoire_response(game.update_repertoire(repertoire_id, body.name, body.lines))


@app.delete("/api/repertoires/{repertoire_id}", status_code=204)
async def delete_repertoire(repertoire_id: str) -> Response:
    game.delete_repertoire(repertoire_id)
    return Response(status_code=204)


def puzzle_response(puzzle: Puzzle) -> PuzzleResponse:
    return PuzzleResponse(id=puzzle.id, fen=puzzle.fen, moves=list(puzzle.moves), rating=puzzle.rating,
                          themes=list(puzzle.themes), source=puzzle.source, opponent_first=puzzle.opponent_first)


# Plain defs: FastAPI runs them in a worker thread while the database (or Lichess) answers.
@app.get("/api/puzzles/themes")
def puzzle_themes() -> PuzzleThemesResponse:
    return PuzzleThemesResponse(
        rating=round(game.puzzle_rating().rating),
        themes=[PuzzleThemeResponse(**asdict(theme)) for theme in game.puzzle_themes()],
    )


@app.post("/api/puzzles/next")
def next_puzzle(body: NextPuzzleRequest) -> PuzzleResponse:
    return puzzle_response(game.next_puzzle(body.include, body.rating_min, body.rating_max, body.themes))


@app.get("/api/puzzles/attempts")
def puzzle_attempts(limit: int = 20, before: int | None = None) -> PuzzleAttemptsResponse:
    items = game.puzzle_attempts(limit, before)
    return PuzzleAttemptsResponse(
        items=[PuzzleAttemptItem(id=item.id, puzzle_id=item.puzzle_id, solved=item.solved, delta=item.delta,
                                 rating_after=round(item.rating_after), at=item.at) for item in items],
        next=items[-1].id if len(items) == max(1, min(limit, 100)) else None,
    )


@app.get("/api/puzzles/{puzzle_id}")
def puzzle(puzzle_id: str) -> PuzzleResponse:
    return puzzle_response(game.puzzle(puzzle_id))


@app.post("/api/puzzles/{puzzle_id}/attempts")
def add_puzzle_attempt(puzzle_id: str, body: PuzzleAttemptRequest) -> PuzzleAttemptResponse:
    attempt = game.add_puzzle_attempt(puzzle_id, body.solved, body.seconds, body.hinted)
    return PuzzleAttemptResponse(rating_before=round(attempt.rating_before),
                                 rating_after=round(attempt.rating_after), delta=attempt.delta)


def cycle_response(progress: CycleProgress | None) -> WoodpeckerCycleResponse | None:
    if progress is None:
        return None
    cycle = progress.cycle
    return WoodpeckerCycleResponse(number=cycle.number, planned_days=cycle.planned_days, started_at=cycle.started_at,
                                   deadline=cycle.deadline, finished_at=cycle.finished_at, total=progress.total,
                                   done=progress.done, solved=progress.solved, seconds=progress.seconds)


def woodpecker_response(state: WoodpeckerState) -> WoodpeckerStateResponse:
    run = state.run
    return WoodpeckerStateResponse(
        status=state.status,
        run=WoodpeckerRunResponse(**asdict(run)) if run else None,
        cycle=cycle_response(state.progress),
        daily_target=state.daily_target,
        next_puzzle=puzzle_response(state.next_puzzle) if state.next_puzzle else None,
    )


@app.get("/api/woodpecker/sets")
def woodpecker_sets() -> list[WoodpeckerSetResponse]:
    return [WoodpeckerSetResponse(id=item.id, version=item.version, title=item.title, size=item.size,
                                  levels=item.levels()) for item in game.woodpecker_sets()]


@app.post("/api/woodpecker/runs")
def start_woodpecker(body: WoodpeckerStartRequest) -> WoodpeckerStateResponse:
    return woodpecker_response(game.start_woodpecker(body.set_id))


@app.get("/api/woodpecker/runs/current")
def woodpecker_state() -> WoodpeckerStateResponse:
    return woodpecker_response(game.woodpecker_state())


@app.post("/api/woodpecker/runs/current/results")
def add_woodpecker_result(body: WoodpeckerResultRequest) -> WoodpeckerResultResponse:
    duplicate, state = game.add_woodpecker_result(body.run_id, body.cycle, body.puzzle_id, body.solved, body.hinted,
                                                  body.seconds)
    return WoodpeckerResultResponse(duplicate=duplicate, cycle=cycle_response(state.progress),
                                    next_puzzle=puzzle_response(state.next_puzzle) if state.next_puzzle else None)


@app.post("/api/woodpecker/runs/current/cycles")
def next_woodpecker_cycle(body: WoodpeckerCycleRequest | None = None) -> WoodpeckerStateResponse:
    return woodpecker_response(game.next_woodpecker_cycle())


@app.get("/api/woodpecker/runs/{run_id}/stats")
def woodpecker_stats(run_id: int) -> WoodpeckerStatsResponse:
    return WoodpeckerStatsResponse(cycles=[
        WoodpeckerCycleStats(**{k: v for k, v in asdict(item.progress).items() if k not in ("cycle", "last_at")},
                             number=item.progress.cycle.number, started_at=item.progress.cycle.started_at,
                             finished_at=item.progress.cycle.finished_at,
                             planned_days=item.progress.cycle.planned_days, actual_days=item.actual_days,
                             accuracy=item.accuracy, avg_seconds=item.avg_seconds)
        for item in game.woodpecker_stats(run_id)
    ])


# The Docker image puts the frontend build next to the package; plain uvicorn has none and skips this.
STATIC_DIR = Path(__file__).resolve().parents[2] / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")
