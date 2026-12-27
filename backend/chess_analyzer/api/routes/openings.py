from fastapi import APIRouter

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import LineDetail, LineSummary, OpeningDetail, OpeningSummary

router = APIRouter(prefix="/api/openings")


@router.get("")
def openings(game: Api) -> list[OpeningSummary]:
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


@router.get("/{opening_id}")
def opening_detail(opening_id: str, game: Api) -> OpeningDetail:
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
