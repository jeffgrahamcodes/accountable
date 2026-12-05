"""Every change is kept: it's all there through a new engine on the same file, as
after a restart. A missing database file is created, migrated and filled with the
sample data at start, and an existing one is left as it is. Two saves at once
wait for each other on SQLite rather than one failing."""

import threading

import tokens
from accountable import config, db, people
from accountable.main import app
from accountable.schema import organizations
from accountable.schema import people as people_table
from conftest import BASE_URL
from fastapi.testclient import TestClient
from sqlalchemy import inspect, select
from sqlalchemy.exc import OperationalError


def restarted() -> TestClient:
    return TestClient(app, base_url=BASE_URL, headers=tokens.headers())


def test_data_written_through_one_engine_is_there_through_a_new_one(client, make, fresh_db):
    org = make.org("Harbor Point Logistics", industry="Logistics")
    contact = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=contact["id"])
    make.move(deal["id"], "proposal")
    make.activity(deal_id=deal["id"], follow_up_date="2026-12-08")

    db.dispose_all()  # as after a restart
    with restarted() as fresh:
        assert fresh.get(f"/api/organizations/{org['id']}").json()["industry"] == "Logistics"
        moved = fresh.get(f"/api/deals/{deal['id']}").json()
        assert (moved["stage"], moved["contact_id"], moved["activity_count"]) == ("proposal", contact["id"], 1)
        assert len(fresh.get(f"/api/deals/{deal['id']}/timeline").json()) == 2


def test_a_missing_database_file_is_created_migrated_and_filled_at_start(tmp_path, monkeypatch):
    path = tmp_path / "nested" / "new.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    assert not path.exists()
    with restarted() as fresh:
        assert path.exists()
        assert "alembic_version" in inspect(db.engine_for(path)).get_table_names()
        assert len(fresh.get("/api/organizations").json()) == 60
        assert len(fresh.get("/api/deals").json()) == 200


def test_an_existing_file_is_left_as_it_is(client, make, fresh_db):
    make.org("Only this one")
    db.dispose_all()
    with restarted() as fresh:
        assert [o["name"] for o in fresh.get("/api/organizations").json()] == ["Only this one"]
    with db.engine_for(fresh_db).connect() as conn:
        assert list(conn.scalars(select(organizations.c.name))) == ["Only this one"]


def test_a_relative_database_path_is_taken_from_the_repo_root(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", "tmp/somewhere.db")
    assert config.db_path() == config.REPO_ROOT / "tmp" / "somewhere.db"
    monkeypatch.delenv("ACCOUNTABLE_DB")
    assert config.db_path() == config.REPO_ROOT / "data" / "accountable.db"


def test_two_saves_that_read_before_writing_wait_for_each_other_rather_than_fail(fresh_db):
    """Every save reads its person's row before it writes. When the second save had
    read too before the first wrote, SQLite refused the second at once (db.py)."""
    second_has_read = threading.Event()
    first_has_written = threading.Event()
    failures: list[OperationalError] = []

    def second_save():
        try:
            with db.write() as conn:
                conn.execute(select(people_table.c.id)).all()
                second_has_read.set()
                first_has_written.wait(timeout=2)
                people.remember(conn, tokens.JO)
        except OperationalError as exc:  # "database is locked"
            failures.append(exc)

    second = threading.Thread(target=second_save)
    with db.write() as conn:
        conn.execute(select(people_table.c.id)).all()
        second.start()
        second_has_read.wait(timeout=0.3)  # held back until this save is done, once saves wait for each other
        people.remember(conn, tokens.TOM)
        first_has_written.set()
    second.join(timeout=5)

    assert failures == []
    with db.read() as conn:
        assert set(conn.scalars(select(people_table.c.email))) == {tokens.TOM.email, tokens.JO.email}
