from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from chess_analyzer.analysis import AnalysisSupersededError, EngineUnavailableError, HumanModelUnavailableError, InvalidPgnError
from chess_analyzer.domain import UnknownLineError
from chess_analyzer.explorer import ExplorerUnavailableError
from chess_analyzer.games import GameSourceUnavailableError, UnknownPlayerError
from chess_analyzer.openings import UnknownOpeningError
from chess_analyzer.services import (
    InvalidGameRequestError,
    InvalidRepertoireError,
    ReviewUnavailableError,
    UnknownGameError,
    UnknownPuzzleError,
    UnknownRepertoireError,
    UnknownReviewError,
    UnknownSessionError,
    UnknownWoodpeckerError,
    WoodpeckerConflictError,
)

NOT_FOUND = (UnknownOpeningError, UnknownLineError, UnknownSessionError, UnknownRepertoireError, UnknownGameError,
             UnknownPlayerError, UnknownReviewError, UnknownPuzzleError, UnknownWoodpeckerError)
"""KeyErrors: the message is the first argument, not str(error), which would add quotes."""

STATUS: dict[type[Exception], int] = {
    EngineUnavailableError: 503,
    ExplorerUnavailableError: 503,
    HumanModelUnavailableError: 503,
    GameSourceUnavailableError: 503,
    ReviewUnavailableError: 503,
    AnalysisSupersededError: 409,
    WoodpeckerConflictError: 409,
    InvalidRepertoireError: 422,
    InvalidGameRequestError: 422,
    InvalidPgnError: 422,
    ValueError: 400,
}
"""Every other domain error and its HTTP status. A subclass of ValueError listed here wins over ValueError."""

WITH_REASON = (ExplorerUnavailableError, GameSourceUnavailableError, HumanModelUnavailableError, ReviewUnavailableError)
"""These also tell the client why (no_token, rate_limited, no_engine, no_maia, ...)."""


async def _not_found(request: Request, error: Exception) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": error.args[0]})


async def _known(request: Request, error: Exception) -> JSONResponse:
    status = next(STATUS[kind] for kind in type(error).__mro__ if kind in STATUS)  # the closest listed class
    content = {"detail": str(error)}
    if isinstance(error, WITH_REASON):
        content["reason"] = error.reason
    return JSONResponse(status_code=status, content=content)


def install_error_handlers(app: FastAPI) -> None:
    """Maps the domain errors to HTTP answers, so routes and services never build error responses."""
    for kind in NOT_FOUND:
        app.add_exception_handler(kind, _not_found)
    for kind in STATUS:
        app.add_exception_handler(kind, _known)
