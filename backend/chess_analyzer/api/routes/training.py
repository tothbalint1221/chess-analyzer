from fastapi import APIRouter

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import HintResponse, MoveRequest, MoveResponse, StartRequest, StartResponse

router = APIRouter(prefix="/api/training")


@router.post("", response_model=StartResponse)
def start_training(body: StartRequest, game: Api):
    return game.start_training(body.opening_id, body.line_id, body.color, body.depth, body.start_ply)


@router.get("/{session_id}/hint")
def hint(session_id: str, game: Api) -> HintResponse:
    return HintResponse(move=game.hint(session_id))


@router.post("/{session_id}/move", response_model=MoveResponse)
def play_move(session_id: str, body: MoveRequest, game: Api):
    return game.play_move(session_id, body.move)
