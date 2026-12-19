from datetime import datetime
from typing import Any

from pydantic import BaseModel, StrictInt


class LineSummary(BaseModel):
    id: str
    name: str
    variation: str
    moves: int
    pgn: str


class OpeningSummary(BaseModel):
    id: str
    name: str
    lines: list[LineSummary]
    custom: bool = False


class LineDetail(LineSummary):
    uci: list[str]
    variation_ply: int


class OpeningDetail(BaseModel):
    id: str
    name: str
    lines: list[LineDetail]
    custom: bool = False


class StartRequest(BaseModel):
    opening_id: str
    line_id: str
    color: str
    depth: StrictInt
    start_ply: StrictInt = 0


class MoveRequest(BaseModel):
    move: str


class HintResponse(BaseModel):
    move: str | None


class TrainingState(BaseModel):
    fen: str
    bot_move: str | None
    done: bool


class StartResponse(TrainingState):
    session_id: str


class MoveResponse(TrainingState):
    correct: bool
    expected: str


class ProfileResponse(BaseModel):
    id: str
    name: str
    settings: dict[str, Any] | None
    favorites: list[str]


class LineStatsResponse(BaseModel):
    opening_id: str
    line_id: str
    color: str
    attempts: int
    clean: int
    streak: int
    best_streak: int
    checked: bool
    practice: int
    last_played: datetime


class StatsResponse(BaseModel):
    lines: list[LineStatsResponse]


class OpeningRequest(BaseModel):
    moves: list[str]


class RecognizedOpeningResponse(BaseModel):
    opening_id: str
    opening_name: str
    line_id: str
    line_name: str
    ply: int


class OpeningResponse(BaseModel):
    opening: RecognizedOpeningResponse | None


class EngineResponse(BaseModel):
    available: bool
    name: str | None


class EvaluateRequest(BaseModel):
    fen: str
    lines: StrictInt = 3
    depth: StrictInt = 10


class EngineLineResponse(BaseModel):
    score_cp: int | None
    mate: int | None
    moves: list[str]


class EvaluationResponse(BaseModel):
    fen: str
    depth: int
    lines: list[EngineLineResponse]


class RepertoireRequest(BaseModel):
    name: str
    lines: list[list[str]]
    """Each line: UCI moves from the start position."""


class RepertoireResponse(RepertoireRequest):
    id: str
    created_at: datetime
    updated_at: datetime


class MasterMoveResponse(BaseModel):
    uci: str
    san: str
    games: int
    white: int
    draws: int
    black: int


class MasterOpeningResponse(BaseModel):
    eco: str
    name: str


class MastersResponse(BaseModel):
    moves: list[MasterMoveResponse]
    """Most played first."""
    total: int
    opening: MasterOpeningResponse | None
