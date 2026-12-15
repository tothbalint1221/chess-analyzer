import os
import tempfile
from pathlib import Path

# The API tests import the real app: keep its profile out of backend/.local.
os.environ.pop("DATABASE_URL", None)
os.environ["PROFILE_FILE"] = str(Path(tempfile.mkdtemp()) / "profile.json")
