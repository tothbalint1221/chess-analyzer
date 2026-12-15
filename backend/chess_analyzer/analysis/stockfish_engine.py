import os
import shutil
import threading
from pathlib import Path

import chess
import chess.engine

from chess_analyzer.analysis.engine import AnalysisSupersededError, Engine, EngineUnavailableError, NoEngine
from chess_analyzer.domain import EngineLine, Evaluation

LOCAL_ENGINE_DIR = Path(__file__).resolve().parents[2] / ".local" / "engine"
IDLE_SECONDS = 60
"""The engine process stops after this long without a request."""
TIME_LIMIT = 20.0
"""No single analysis runs longer than this, whatever the depth."""
HASH_MB = 64
LIGHT_DEPTH = 8
"""A one-line analysis up to this depth (the evaluation bar alone) runs on one thread."""


def find_stockfish() -> str | None:
    """STOCKFISH_PATH, then backend/.local/engine, then PATH and Debian's /usr/games (Docker).
    STOCKFISH_PATH set to an empty value means: no engine (the tests use this)."""
    if os.environ.get("STOCKFISH_PATH") == "":
        return None
    candidates = [os.environ.get("STOCKFISH_PATH"), *LOCAL_ENGINE_DIR.glob("stockfish*.exe"),
                  *LOCAL_ENGINE_DIR.glob("stockfish"), shutil.which("stockfish"), "/usr/games/stockfish"]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    return None


def create_engine() -> Engine:
    path = find_stockfish()
    return StockfishEngine(path) if path else NoEngine()


class StockfishEngine(Engine):
    """One Stockfish process, started on the first request and stopped when idle.
    Only one analysis runs at a time; a new request stops the running one."""

    def __init__(self, path: str) -> None:
        self._path = path
        self._engine: chess.engine.SimpleEngine | None = None
        self._run_lock = threading.Lock()  # one analysis at a time
        self._state_lock = threading.Lock()  # guards the fields below
        self._generation = 0
        self._running: chess.engine.SimpleAnalysisResult | None = None
        self._idle_timer: threading.Timer | None = None

    @property
    def name(self) -> str | None:
        return "Stockfish"

    def evaluate(self, fen: str, lines: int, depth: int) -> Evaluation:
        board = chess.Board(fen)
        with self._state_lock:
            self._generation += 1
            mine = self._generation
            if self._running is not None:
                self._running.stop()
            self._cancel_idle_timer()

        with self._run_lock:
            if mine != self._generation:
                raise AnalysisSupersededError("A newer analysis replaced this one")
            try:
                engine = self._started()
                light = lines == 1 and depth <= LIGHT_DEPTH
                engine.configure({"Threads": 1 if light else max(1, min(4, (os.cpu_count() or 2) // 2))})
                with engine.analysis(board, chess.engine.Limit(depth=depth, time=TIME_LIMIT), multipv=lines) as analysis:
                    with self._state_lock:
                        self._running = analysis
                    analysis.wait()
                    infos = list(analysis.multipv)
            except chess.engine.EngineError as error:
                self._quit()
                raise EngineUnavailableError(f"Stockfish failed: {error}") from None
            finally:
                with self._state_lock:
                    self._running = None
                    self._start_idle_timer()
            if mine != self._generation:
                raise AnalysisSupersededError("A newer analysis replaced this one")
        return to_evaluation(fen, infos)

    def close(self) -> None:
        with self._state_lock:
            self._cancel_idle_timer()
            if self._running is not None:
                self._running.stop()
        with self._run_lock:
            self._quit()

    def _started(self) -> chess.engine.SimpleEngine:
        if self._engine is None:
            try:
                self._engine = chess.engine.SimpleEngine.popen_uci(self._path)
            except (OSError, chess.engine.EngineError) as error:
                raise EngineUnavailableError(f"Cannot start Stockfish: {error}") from None
            self._engine.configure({"Hash": HASH_MB})
        return self._engine

    def _quit(self) -> None:
        if self._engine is not None:
            try:
                self._engine.quit()
            except (chess.engine.EngineError, chess.engine.EngineTerminatedError, TimeoutError):
                pass
            self._engine = None

    def _start_idle_timer(self) -> None:
        self._idle_timer = threading.Timer(IDLE_SECONDS, self._stop_when_idle)
        self._idle_timer.daemon = True
        self._idle_timer.start()

    def _cancel_idle_timer(self) -> None:
        if self._idle_timer is not None:
            self._idle_timer.cancel()
            self._idle_timer = None

    def _stop_when_idle(self) -> None:
        if self._run_lock.acquire(blocking=False):
            try:
                self._quit()
            finally:
                self._run_lock.release()


def to_evaluation(fen: str, infos: list[chess.engine.InfoDict]) -> Evaluation:
    lines = []
    depth = 0
    for info in infos:
        if "score" not in info or not info.get("pv"):
            continue
        score = info["score"].white()
        depth = max(depth, info.get("depth", 0))
        lines.append(EngineLine(score.score(), score.mate(), tuple(move.uci() for move in info["pv"])))
    return Evaluation(fen, depth, tuple(lines))
