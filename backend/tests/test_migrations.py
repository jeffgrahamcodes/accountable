"""The migrations build exactly what schema.py declares, and each start prepares
the database (running.md, First start): a new one is filled with the sample data
once, one with its tables never is, and a file from before migrations is refused."""

import asyncio
import warnings

import pytest
from accountable import clock, config, db, migrate, seed
from accountable.main import app, lifespan
from accountable.schema import metadata, organizations
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import func, insert, inspect, select


def organization_count(engine) -> int:
    with engine.connect() as conn:
        return conn.scalar(select(func.count()).select_from(organizations))


def test_alembic_finds_no_difference_between_the_migrations_and_schema_py(engine):
    with engine.connect() as conn, warnings.catch_warnings():
        # SQLite can't reflect the index on lower(name), so it's checked below instead.
        warnings.simplefilter("ignore")
        assert compare_metadata(MigrationContext.configure(conn), metadata) == []
    with engine.connect() as conn:
        sql = conn.exec_driver_sql("SELECT sql FROM sqlite_master WHERE name = 'ux_organizations_name'").scalar()
    assert sql is not None and "UNIQUE" in sql and "lower(name)" in sql


def test_a_new_database_gets_the_sample_data_once(tmp_path):
    engine = db.engine_for(tmp_path / "new.db")
    migrate.prepare(engine)
    assert organization_count(engine) == 60
    migrate.prepare(engine)
    assert organization_count(engine) == 60


def test_a_start_that_fails_half_way_leaves_the_database_new(tmp_path, monkeypatch):
    engine = db.engine_for(tmp_path / "new.db")

    def fails(conn, size):
        raise RuntimeError("the connection dropped")

    monkeypatch.setattr(seed, "fill", fails)
    with pytest.raises(RuntimeError):
        migrate.prepare(engine)
    assert inspect(engine).get_table_names() == []
    monkeypatch.undo()
    migrate.prepare(engine)
    assert organization_count(engine) == 60


def test_a_database_with_its_tables_never_gets_the_sample_data_even_when_empty(engine):
    migrate.prepare(engine)
    assert organization_count(engine) == 0


def add_organization(engine, name: str) -> None:
    stamp = clock.real_now()
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(name=name, created_at=stamp, updated_at=stamp))


def test_a_database_with_its_tables_keeps_its_data(engine):
    add_organization(engine, "Ours")
    migrate.prepare(engine)
    with engine.connect() as conn:
        assert list(conn.scalars(select(organizations.c.name))) == ["Ours"]


def made_before_migrations(path):
    engine = db.engine_for(path)
    metadata.create_all(engine)
    add_organization(engine, "Old")
    return engine


def test_a_file_from_before_migrations_is_refused_with_its_message(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "REPO_ROOT", tmp_path)
    engine = made_before_migrations(tmp_path / "data" / "accountable.db")
    with pytest.raises(migrate.MadeBeforeMigrations) as refused:
        migrate.prepare(engine)
    assert str(refused.value) == (
        "data/accountable.db was made before migrations. Run npm run seed to rebuild it with fresh sample data."
    )
    assert "alembic_version" not in inspect(engine).get_table_names()
    with engine.connect() as conn:
        assert list(conn.scalars(select(organizations.c.name))) == ["Old"]


def test_the_backend_stops_at_start_on_a_file_from_before_migrations(tmp_path, monkeypatch, capsys):
    path = tmp_path / "old.db"
    made_before_migrations(path)
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))

    async def start():
        async with lifespan(app):
            pass

    with pytest.raises(SystemExit) as stopped:
        asyncio.run(start())
    assert stopped.value.code == 1
    assert (
        "was made before migrations. Run npm run seed to rebuild it with fresh sample data." in capsys.readouterr().err
    )
