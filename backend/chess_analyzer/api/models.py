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


class LineDetail(LineSummary):
    uci: list[str]
    variation_ply: int


class OpeningDetail(BaseModel):
    id: str
    name: str
    lines: list[LineDetail]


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
