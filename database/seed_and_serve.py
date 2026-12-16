"""Temporary Render start command: migrate, seed demo data, then serve."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
DATABASE = APP / "database"
os.chdir(DATABASE)
subprocess.check_call(["alembic", "upgrade", "head"])
subprocess.check_call([sys.executable, str(DATABASE / "seeds" / "seed.py")])
os.execvp(
    "uvicorn",
    [
        "uvicorn",
        "agenttrust_control_plane.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        os.environ.get("PORT", "8000"),
    ],
)
