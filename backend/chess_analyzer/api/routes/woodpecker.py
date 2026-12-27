from dataclasses import asdict

from fastapi import APIRouter

from chess_analyzer.api.deps import Api
from chess_analyzer.api.models import (
    WoodpeckerCycleRequest,
    WoodpeckerCycleResponse,
    WoodpeckerCycleStats,
    WoodpeckerResultRequest,
    WoodpeckerResultResponse,
    WoodpeckerRunResponse,
    WoodpeckerSetResponse,
    WoodpeckerStartRequest,
    WoodpeckerStateResponse,
    WoodpeckerStatsResponse,
)
from chess_analyzer.api.routes.puzzles import puzzle_response
from chess_analyzer.services import WoodpeckerState
from chess_analyzer.services.woodpecker_service import CycleProgress

router = APIRouter(prefix="/api/woodpecker")


def cycle_response(progress: CycleProgress | None) -> WoodpeckerCycleResponse | None:
    if progress is None:
        return None
    cycle = progress.cycle
    return WoodpeckerCycleResponse(number=cycle.number, planned_days=cycle.planned_days, started_at=cycle.started_at,
                                   deadline=cycle.deadline, finished_at=cycle.finished_at, total=progress.total,
                                   done=progress.done, solved=progress.solved, seconds=progress.seconds)


def woodpecker_response(state: WoodpeckerState) -> WoodpeckerStateResponse:
    run = state.run
    return WoodpeckerStateResponse(
        status=state.status,
        run=WoodpeckerRunResponse(**asdict(run)) if run else None,
        cycle=cycle_response(state.progress),
        daily_target=state.daily_target,
        next_puzzle=puzzle_response(state.next_puzzle) if state.next_puzzle else None,
    )


@router.get("/sets")
def woodpecker_sets(game: Api) -> list[WoodpeckerSetResponse]:
    return [WoodpeckerSetResponse(id=item.id, version=item.version, title=item.title, size=item.size,
                                  levels=item.levels()) for item in game.woodpecker_sets()]


@router.post("/runs")
def start_woodpecker(body: WoodpeckerStartRequest, game: Api) -> WoodpeckerStateResponse:
    return woodpecker_response(game.start_woodpecker(body.set_id))


@router.get("/runs/current")
def woodpecker_state(game: Api) -> WoodpeckerStateResponse:
    return woodpecker_response(game.woodpecker_state())


@router.post("/runs/current/results")
def add_woodpecker_result(body: WoodpeckerResultRequest, game: Api) -> WoodpeckerResultResponse:
    duplicate, state = game.add_woodpecker_result(body.run_id, body.cycle, body.puzzle_id, body.solved, body.hinted,
                                                  body.seconds)
    return WoodpeckerResultResponse(duplicate=duplicate, cycle=cycle_response(state.progress),
                                    next_puzzle=puzzle_response(state.next_puzzle) if state.next_puzzle else None)


@router.post("/runs/current/cycles")
def next_woodpecker_cycle(game: Api, body: WoodpeckerCycleRequest | None = None) -> WoodpeckerStateResponse:
    return woodpecker_response(game.next_woodpecker_cycle())


@router.get("/runs/{run_id}/stats")
def woodpecker_stats(run_id: int, game: Api) -> WoodpeckerStatsResponse:
    return WoodpeckerStatsResponse(cycles=[
        WoodpeckerCycleStats(**{k: v for k, v in asdict(item.progress).items() if k not in ("cycle", "last_at")},
                             number=item.progress.cycle.number, started_at=item.progress.cycle.started_at,
                             finished_at=item.progress.cycle.finished_at,
                             planned_days=item.progress.cycle.planned_days, actual_days=item.actual_days,
                             accuracy=item.accuracy, avg_seconds=item.avg_seconds)
        for item in game.woodpecker_stats(run_id)
    ])
