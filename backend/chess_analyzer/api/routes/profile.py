from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, Response

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import LineStatsResponse, ProfileResponse, StatsResponse

router = APIRouter(prefix="/api")


@router.get("/profile")
def profile(game: Api) -> ProfileResponse:
    return ProfileResponse(**asdict(game.profile()))


@router.put("/profile/settings")
def save_settings(settings: dict[str, Any], game: Api) -> dict[str, Any]:
    return game.save_settings(settings)


@router.patch("/profile/settings")
def update_settings(changes: dict[str, Any], game: Api) -> dict[str, Any]:
    """Changes only the settings sent, also inside engine and shortcuts, and answers with all of them."""
    return game.update_settings(changes)


@router.put("/profile/favorites/{key:path}", status_code=204)
def add_favorite(key: str, game: Api) -> Response:
    game.add_favorite(key)
    return Response(status_code=204)


@router.delete("/profile/favorites/{key:path}", status_code=204)
def remove_favorite(key: str, game: Api) -> Response:
    game.remove_favorite(key)
    return Response(status_code=204)


@router.get("/stats")
def stats(game: Api) -> StatsResponse:
    return StatsResponse(
        lines=[LineStatsResponse(**asdict(line), checked=line.checked) for line in game.stats()]
    )
