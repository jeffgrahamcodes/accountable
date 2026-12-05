"""The engine, connections, and creating (and first-start seeding) the database file.

SQLite's connect timeout is 15 seconds, so the app waits for a seed running
beside it instead of failing. Python 3.12's autocommit=False keeps table
changes inside transactions, so the seed's rebuild is all or nothing."""

from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import Connection, Engine, create_engine

from . import config
from .schema import metadata

_engines: dict[Path, Engine] = {}


def engine_for(path: Path) -> Engine:
    path = Path(path)
    if path not in _engines:
        path.parent.mkdir(parents=True, exist_ok=True)
        _engines[path] = create_engine(
            f"sqlite:///{path}",
            connect_args={"timeout": 15, "check_same_thread": False, "autocommit": False},
        )
    return _engines[path]


def get_engine() -> Engine:
    return engine_for(config.db_path())


@contextmanager
def read() -> Generator[Connection]:
    with get_engine().connect() as conn:
        yield conn


@contextmanager
def write() -> Generator[Connection]:
    """One transaction: committed when the block ends, rolled back on error."""
    with get_engine().begin() as conn:
        yield conn


def create_tables(engine: Engine) -> None:
    metadata.create_all(engine)


def ensure_database() -> None:
    """On startup: a missing file is created and filled with the sample data.
    An existing file is left as it is."""
    path = config.db_path()
    if path.exists():
        return
    engine = engine_for(path)
    from .seed import seed  # imported here: seeding pulls in Faker

    seed("sample", engine)


def dispose_all() -> None:
    for engine in _engines.values():
        engine.dispose()
    _engines.clear()
