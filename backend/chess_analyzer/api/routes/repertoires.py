from fastapi import APIRouter, Response

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import RepertoireRequest, RepertoireResponse
from chess_analyzer.domain import Repertoire

router = APIRouter(prefix="/api/repertoires")


def repertoire_response(repertoire: Repertoire) -> RepertoireResponse:
    return RepertoireResponse(
        id=repertoire.id,
        name=repertoire.name,
        lines=[list(line) for line in repertoire.lines],
        created_at=repertoire.created_at,
        updated_at=repertoire.updated_at,
    )


@router.get("")
def repertoires(game: Api) -> list[RepertoireResponse]:
    return [repertoire_response(repertoire) for repertoire in game.repertoires()]


@router.post("", status_code=201)
def create_repertoire(body: RepertoireRequest, game: Api) -> RepertoireResponse:
    return repertoire_response(game.create_repertoire(body.name, body.lines))


@router.put("/{repertoire_id}")
def update_repertoire(repertoire_id: str, body: RepertoireRequest, game: Api) -> RepertoireResponse:
    return repertoire_response(game.update_repertoire(repertoire_id, body.name, body.lines))


@router.delete("/{repertoire_id}", status_code=204)
def delete_repertoire(repertoire_id: str, game: Api) -> Response:
    game.delete_repertoire(repertoire_id)
    return Response(status_code=204)
