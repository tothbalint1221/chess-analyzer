from dataclasses import asdict
from typing import Any

from fastapi import APIRouter

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import (
    GameDetailResponse,
    GameListResponse,
    GameSummaryResponse,
    IdeaResponse,
    ImportRequest,
    ImportResponse,
    MotifResponse,
    QueuedResponse,
    ReviewedMoveResponse,
    ReviewRequest,
    ReviewResponse,
    ReviewStatusResponse,
)
from chess_analyzer.domain import Game
from chess_analyzer.facade import GameApi
from chess_analyzer.services import ReviewState

router = APIRouter(prefix="/api/games")


def game_fields(item: Game, state: ReviewState | None) -> dict[str, Any]:
    return dict(
        id=item.id, source=item.source, url=item.url, white=item.white, black=item.black,
        white_elo=item.white_elo, black_elo=item.black_elo, result=item.result, played_at=item.played_at,
        time_class=item.time_class, user_color=item.user_color, opening=item.opening, plies=item.plies,
        review=ReviewStatusResponse(status=state.status, progress=round(state.progress, 3)) if state else None,
    )


def summaries(game: GameApi, items: list[Game]) -> list[GameSummaryResponse]:
    states = game.review_states(items)
    return [GameSummaryResponse(**game_fields(item, states.get(item.id))) for item in items]


@router.post("/import")
def import_games(body: ImportRequest, game: Api) -> ImportResponse:
    result = game.import_games(body.source, body.username, body.pgn, body.time_classes, body.limit,
                               body.opponent, body.color)
    return ImportResponse(imported=result.imported, skipped=result.skipped, games=summaries(game, result.games))


@router.get("")
def games(game: Api, limit: int = 50, offset: int = 0) -> GameListResponse:
    items, total = game.games(limit, offset)
    return GameListResponse(games=summaries(game, items), total=total)


@router.get("/{game_id}")
def game_detail(game_id: str, game: Api) -> GameDetailResponse:
    item = game.game(game_id)
    return GameDetailResponse(**game_fields(item, game.review_states([item]).get(item.id)),
                              start_fen=item.start_fen, moves=list(item.moves), pgn=item.pgn,
                              clocks=list(item.clocks) if item.clocks else None)


@router.post("/review", status_code=202)
def review_all_games(body: ReviewRequest, game: Api) -> QueuedResponse:
    return QueuedResponse(queued=game.request_all_reviews(body.depth, body.rules))


@router.post("/{game_id}/review", status_code=202)
def review_game(game_id: str, body: ReviewRequest, game: Api) -> ReviewStatusResponse:
    state = game.request_review(game_id, body.depth, body.rules)
    return ReviewStatusResponse(status=state.status, progress=round(state.progress, 3))


@router.get("/{game_id}/review")
def game_review(game_id: str, game: Api) -> ReviewResponse:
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
