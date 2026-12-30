import os
import tempfile
from pathlib import Path

# The API tests import the real app: keep its profile out of backend/.local.
os.environ.pop("DATABASE_URL", None)
os.environ["PROFILE_FILE"] = str(Path(tempfile.mkdtemp()) / "profile.json")
# Tests never start a real Stockfish unless a test asks for one.
os.environ["STOCKFISH_PATH"] = ""
# Nor the Maia model, which is not part of the repository.
os.environ["MAIA_PATH"] = ""
# Tests never call Lichess with the real token from .env.
os.environ["LICHESS_TOKEN"] = ""
