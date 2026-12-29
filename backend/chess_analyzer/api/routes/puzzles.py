from dataclasses import asdict

from fastapi import APIRouter

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import (
    NextPuzzleRequest,
    PuzzleAttemptItem,
    PuzzleAttemptRequest,
    PuzzleAttemptResponse,
    PuzzleAttemptsResponse,
    PuzzleResponse,
    PuzzleThemeResponse,
    PuzzleThemesResponse,
)
from chess_analyzer.domain import Puzzle

router = APIRouter(prefix="/api/puzzles")


def puzzle_response(puzzle: Puzzle) -> PuzzleResponse:
    return PuzzleResponse(id=puzzle.id, fen=puzzle.fen, moves=list(puzzle.moves), rating=puzzle.rating,
                          themes=list(puzzle.themes), source=puzzle.source, opponent_first=puzzle.opponent_first,
                          history_moves=list(puzzle.history))


@router.get("/themes")
def puzzle_themes(game: Api) -> PuzzleThemesResponse:
    return PuzzleThemesResponse(
        rating=round(game.puzzle_rating().rating),
        themes=[PuzzleThemeResponse(**asdict(theme)) for theme in game.puzzle_themes()],
    )


@router.post("/next")
def next_puzzle(body: NextPuzzleRequest, game: Api) -> PuzzleResponse:
    return puzzle_response(game.next_puzzle(body.include, body.rating_min, body.rating_max, body.themes))


@router.get("/attempts")
def puzzle_attempts(game: Api, limit: int = 20, before: int | None = None) -> PuzzleAttemptsResponse:
    items = game.puzzle_attempts(limit, before)
    return PuzzleAttemptsResponse(
        items=[PuzzleAttemptItem(id=item.id, puzzle_id=item.puzzle_id, solved=item.solved, delta=item.delta,
                                 rating_after=round(item.rating_after), at=item.at) for item in items],
        next=items[-1].id if len(items) == max(1, min(limit, 100)) else None,
    )


@router.get("/{puzzle_id}")
def puzzle(puzzle_id: str, game: Api) -> PuzzleResponse:
    return puzzle_response(game.puzzle(puzzle_id))


@router.post("/{puzzle_id}/attempts")
def add_puzzle_attempt(puzzle_id: str, body: PuzzleAttemptRequest, game: Api) -> PuzzleAttemptResponse:
    attempt = game.add_puzzle_attempt(puzzle_id, body.solved, body.seconds, body.hinted)
    return PuzzleAttemptResponse(rating_before=round(attempt.rating_before),
                                 rating_after=round(attempt.rating_after), delta=attempt.delta)
