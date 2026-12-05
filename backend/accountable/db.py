"""The engines, connections, and preparing the database at start.

One engine per database URL: the team's Postgres when DATABASE_URL is set, or
else the local SQLite file.
- SQLite waits up to 15 seconds for a lock, so the app waits for a seed running
  beside it instead of failing. Python 3.12's autocommit=False keeps table
  changes inside transactions, so the seed's rebuild is all or nothing. Its own
  lower() folds only A to Z, so every connection gets one that folds every
  letter, as Postgres's does (search.md).
- Postgres keeps a small pool, because Supabase's session pooler allows few
  connections, and checks each connection before use, because the pooler
  closes ones left idle."""

from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import Connection, Engine, create_engine, event
from sqlalchemy.engine import make_url

from . import config, migrate

_engines: dict[str, Engine] = {}


def sqlite_url(path: Path) -> str:
    return f"sqlite:///{path}"


def _lower(text):
    return text.lower() if isinstance(text, str) else text


def _fold_every_letter(dbapi_connection, _record) -> None:
    # Deterministic, so the unique index on lower(name) and the queries that use it always agree.
    dbapi_connection.create_function("lower", 1, _lower, deterministic=True)


def _sqlite(url: str) -> Engine:
    Path(make_url(url).database or "").parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, connect_args={"timeout": 15, "check_same_thread": False, "autocommit": False})
    event.listen(engine, "connect", _fold_every_letter)
    return engine


def _postgres(url: str) -> Engine:
    return create_engine(url, pool_size=5, max_overflow=5, pool_pre_ping=True)


def engine_for(target: str | Path) -> Engine:
    """The engine for a database URL, or for a SQLite file's path."""
    url = sqlite_url(target) if isinstance(target, Path) else target
    if url not in _engines:
        _engines[url] = _postgres(url) if make_url(url).get_backend_name() == "postgresql" else _sqlite(url)
    return _engines[url]


def get_engine() -> Engine:
    return engine_for(config.database_url())


@contextmanager
def read() -> Generator[Connection]:
    with get_engine().connect() as conn:
        yield conn


@contextmanager
def write() -> Generator[Connection]:
    """One transaction: committed when the block ends, rolled back on error."""
    with get_engine().begin() as conn:
        yield conn


def ensure_database() -> None:
    """On start: run any migrations that haven't run, and fill a new database."""
    migrate.prepare(get_engine())


def dispose_all() -> None:
    for engine in _engines.values():
        engine.dispose()
    _engines.clear()
