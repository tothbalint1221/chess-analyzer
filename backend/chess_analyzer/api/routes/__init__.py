"""One FastAPI router per feature. Routes only translate HTTP to GameApi calls and back."""

from chess_analyzer.api.routes import analysis, games, openings, profile, puzzles, repertoires, training, woodpecker

ROUTERS = [openings.router, training.router, profile.router, analysis.router, games.router, repertoires.router,
           puzzles.router, woodpecker.router]
