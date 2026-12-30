from dataclasses import asdict

from fastapi import APIRouter

from chess_analyzer.analysis import TreeMove
from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import (
    EngineLineResponse,
    EngineResponse,
    EvaluateRequest,
    EvaluationResponse,
    HumanMoveResponse,
    HumanMovesRequest,
    HumanMovesResponse,
    LoadRequest,
    LoadResponse,
    MasterMoveResponse,
    MasterOpeningResponse,
    MastersResponse,
    OpeningRequest,
    OpeningResponse,
    RecognizedOpeningResponse,
    TreeMoveResponse,
)

router = APIRouter(prefix="/api")


@router.post("/analysis/opening")
def recognize_opening(body: OpeningRequest, game: Api) -> OpeningResponse:
    opening = game.recognize_opening(body.moves)
    return OpeningResponse(opening=RecognizedOpeningResponse(**asdict(opening)) if opening else None)


@router.get("/analysis/engine")
def engine(game: Api) -> EngineResponse:
    name = game.engine_name()
    return EngineResponse(available=name is not None, name=name)


def tree_move_response(move: TreeMove) -> TreeMoveResponse:
    return TreeMoveResponse(
        uci=move.uci, san=move.san, comment=move.comment,
        variations=[[tree_move_response(item) for item in variation] for variation in move.variations],
    )


@router.post("/analysis/pgn")
def load_analysis(body: LoadRequest, game: Api) -> LoadResponse:
    tree = game.load_analysis(body.text)
    return LoadResponse(start_fen=tree.start_fen, headers=tree.headers,
                        moves=[tree_move_response(move) for move in tree.moves], has_more=tree.has_more)


@router.post("/analysis/evaluate")
def evaluate(body: EvaluateRequest, game: Api) -> EvaluationResponse:
    # Runs in a worker thread, like every route here, so a newer request can stop this one.
    evaluation = game.evaluate(body.fen, body.lines, body.depth)
    return EvaluationResponse(
        fen=evaluation.fen,
        depth=evaluation.depth,
        lines=[EngineLineResponse(score_cp=line.score_cp, mate=line.mate, moves=list(line.moves)) for line in evaluation.lines],
    )


@router.post("/analysis/maia")
def estimate_human_moves(body: HumanMovesRequest, game: Api) -> HumanMovesResponse:
    estimate = game.estimate_human_moves(body.start_fen, body.moves, body.white_elo, body.black_elo)
    return HumanMovesResponse(fen=estimate.fen, moves=[HumanMoveResponse(**asdict(move)) for move in estimate.moves])


@router.get("/explorer/masters")
def masters(fen: str, game: Api) -> MastersResponse:
    position = game.masters(fen)
    return MastersResponse(
        moves=[MasterMoveResponse(**asdict(move)) for move in position.moves],
        total=position.total,
        opening=MasterOpeningResponse(**asdict(position.opening)) if position.opening else None,
    )
