"""Settings from the environment: the database, Supabase, the team's time zone,
Render's host name and the frozen clock. An empty value counts as not set."""

import os
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.engine import make_url

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = "data/accountable.db"


class SettingError(RuntimeError):
    pass


def _setting(name: str) -> str | None:
    value = os.environ.get(name, "").strip()
    return value or None


def db_path() -> Path:
    """The SQLite file. A relative ACCOUNTABLE_DB is taken from the repo root."""
    path = Path(_setting("ACCOUNTABLE_DB") or DEFAULT_DB)
    if not path.is_absolute():
        path = REPO_ROOT / path
    return path


def postgres_url() -> str | None:
    """DATABASE_URL as SQLAlchemy's psycopg URL, or None when it isn't set."""
    raw = _setting("DATABASE_URL")
    if raw is None:
        return None
    url = make_url(raw)
    if url.get_backend_name() == "postgresql":
        url = url.set(drivername="postgresql+psycopg")
    return url.render_as_string(hide_password=False)


def database_url() -> str:
    """The team's Postgres when DATABASE_URL is set, or else the SQLite file."""
    return postgres_url() or f"sqlite:///{db_path()}"


def supabase_url() -> str:
    """The Supabase project's address, https://<project>.supabase.co, or the stand-in's."""
    url = _setting("SUPABASE_URL")
    if url is None:
        raise SettingError(
            "SUPABASE_URL isn't set. The backend checks every sign-in against it. See docs/STATUS.md, How to run."
        )
    return url.rstrip("/")


def timezone() -> ZoneInfo | None:
    """The team's time zone (decision 10), or None for the computer's own."""
    name = _setting("ACCOUNTABLE_TIMEZONE")
    if name is None:
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise SettingError(
            f"ACCOUNTABLE_TIMEZONE is {name!r}, which isn't a time zone such as America/New_York."
        ) from exc


def render_host() -> str | None:
    """The service's own onrender.com host name, which Render sets."""
    return _setting("RENDER_EXTERNAL_HOSTNAME")


def frozen_now() -> str | None:
    """ACCOUNTABLE_TODAY, a local date and time such as 2026-12-03T15:00:00."""
    return _setting("ACCOUNTABLE_TODAY")
