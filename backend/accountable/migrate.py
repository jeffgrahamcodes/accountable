"""Alembic's migrations, run in code on a connection inside its transaction, so
there's no alembic.ini. Every start runs prepare(), before the first request:

- a new database, with none of the tables, is built and filled with the sample
  data, in one transaction, so a start that fails half-way leaves it new
- one with its tables and alembic_version is brought up to date, and never filled
- one with tables but no alembic_version was made before migrations, and is refused
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, Engine, inspect

from . import config
from .schema import metadata

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
VERSION_TABLE = "alembic_version"


class MadeBeforeMigrations(RuntimeError):
    pass


def alembic_config(conn: Connection) -> Config:
    settings = Config()
    settings.set_main_option("script_location", str(MIGRATIONS))
    settings.attributes["connection"] = conn
    return settings


def upgrade(conn: Connection) -> None:
    """Run every migration that hasn't run yet, inside conn's transaction."""
    command.upgrade(alembic_config(conn), "head")


def _refusal(engine: Engine) -> str:
    if engine.dialect.name == "sqlite":
        path = Path(engine.url.database or "")
        name = path.relative_to(config.REPO_ROOT) if path.is_relative_to(config.REPO_ROOT) else path
        return f"{name.as_posix()} was made before migrations. Run npm run seed to rebuild it with fresh sample data."
    return "The database has Accountable's tables but no record of migrations, so it was left as it is."


def prepare(engine: Engine) -> None:
    from .seed import fill  # imported here: the sample data pulls in Faker

    with engine.begin() as conn:
        existing = set(inspect(conn).get_table_names())
        if VERSION_TABLE in existing:
            upgrade(conn)
        elif existing & set(metadata.tables):
            raise MadeBeforeMigrations(_refusal(engine))
        else:
            upgrade(conn)
            fill(conn, "sample")
