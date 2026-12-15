from dataclasses import asdict
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from chess_analyzer.api.models import (
    HintResponse,
    LineStatsResponse,
    LineDetail,
    LineSummary,
    MoveRequest,
    MoveResponse,
    OpeningDetail,
    OpeningSummary,
    ProfileResponse,
    StartRequest,
    StartResponse,
    StatsResponse,
)
from chess_analyzer.domain import UnknownLineError
from chess_analyzer.facade import create_game_api
from chess_analyzer.openings import UnknownOpeningError
from chess_analyzer.services import UnknownSessionError


app = FastAPI(title="Chess Analyzer")
app.add_middleware(GZipMiddleware, minimum_size=1000)  # the opening list is ~600 KB, ~100 KB compressed
game = create_game_api()


@app.exception_handler(UnknownOpeningError)
@app.exception_handler(UnknownLineError)
@app.exception_handler(UnknownSessionError)
async def not_found(request: Request, error: KeyError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": error.args[0]})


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


# The Docker image puts the frontend build next to the package; plain uvicorn has none and skips this.
STATIC_DIR = Path(__file__).resolve().parents[2] / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")
