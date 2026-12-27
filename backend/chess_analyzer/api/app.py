from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles

from chess_analyzer.api.errors import install_error_handlers
from chess_analyzer.api.routes import ROUTERS
from chess_analyzer.facade import create_game_api

# Every route is a plain def: FastAPI runs it in a worker thread, so a slow database (a waking Neon),
# Stockfish or Lichess never blocks the other requests. Objects that keep state in this process lock
# themselves (see chess_analyzer/locking.py).


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    app.state.game.close()  # stop the engine process and close database connections with the server


app = FastAPI(title="Chess Analyzer", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)  # the opening list is ~600 KB, ~100 KB compressed
app.state.game = create_game_api()
install_error_handlers(app)
for router in ROUTERS:
    app.include_router(router)

# The Docker image puts the frontend build next to the package; plain uvicorn has none and skips this.
STATIC_DIR = Path(__file__).resolve().parents[2] / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")
