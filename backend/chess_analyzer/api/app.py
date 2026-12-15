from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from chess_analyzer.api.models import (
    HintResponse,
    LineDetail,
    LineSummary,
    MoveRequest,
    MoveResponse,
    OpeningDetail,
    OpeningSummary,
    StartRequest,
    StartResponse,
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
