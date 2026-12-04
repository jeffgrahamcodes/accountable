"""Settings from the environment: the database file, ports and the frozen clock."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = "data/accountable.db"


def db_path() -> Path:
    """The SQLite file. A relative ACCOUNTABLE_DB is taken from the repo root."""
    raw = os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB
    path = Path(raw)
    if not path.is_absolute():
        path = REPO_ROOT / path
    return path


def frozen_now() -> str | None:
    """ACCOUNTABLE_TODAY, a local date and time such as 2026-12-03T15:00:00."""
    return os.environ.get("ACCOUNTABLE_TODAY") or None
