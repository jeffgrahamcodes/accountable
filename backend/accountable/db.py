"""The engines, connections, and preparing the database at start.

One engine per database URL: the team's Postgres when DATABASE_URL is set, or
else the local SQLite file.
- SQLite waits up to 15 seconds for a lock, so the app waits for a seed running
  beside it instead of failing. Each transaction begins with an explicit BEGIN,
  so table changes stay inside it and the seed's rebuild is all or nothing.
  Every transaction but a read takes the write lock as it begins (running.md).
  Its own lower() folds only A to Z, so every connection gets one that folds
  every letter, as Postgres's does (search.md).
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
# The execution option that marks a connection as one that only reads.
_READS_ONLY = "accountable_reads_only"


def sqlite_url(path: Path) -> str:
    return f"sqlite:///{path}"


def _lower(text):
    return text.lower() if isinstance(text, str) else text


def _prepare_sqlite(dbapi_connection, _record) -> None:
    # The driver begins no transactions of its own: _begin_sqlite does, as SQLAlchemy's docs advise.
    dbapi_connection.isolation_level = None
    # Deterministic, so the unique index on lower(name) and the queries that use it always agree.
    dbapi_connection.create_function("lower", 1, _lower, deterministic=True)


def _begin_sqlite(conn: Connection) -> None:
    """A transaction that may write takes the write lock as it begins. Otherwise a save
    that read before writing, as each one does when it checks its person's row, would
    fail rather than wait when another save got the lock first: SQLite can't turn a
    read lock into a write lock while someone else holds one, however long it waits."""
    reads_only = conn.get_execution_options().get(_READS_ONLY, False)
    conn.exec_driver_sql("BEGIN" if reads_only else "BEGIN IMMEDIATE")


def _sqlite(url: str) -> Engine:
    Path(make_url(url).database or "").parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, connect_args={"timeout": 15, "check_same_thread": False})
    event.listen(engine, "connect", _prepare_sqlite)
    event.listen(engine, "begin", _begin_sqlite)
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
        conn.execution_options(**{_READS_ONLY: True})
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
