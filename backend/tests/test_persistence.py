"""Every change is kept: it's all there through a new engine on the same file, as
after a restart. A missing database file is created and seeded on startup."""

from fastapi.testclient import TestClient
from sqlalchemy import select

from accountable import db
from accountable.main import app
from accountable.schema import organizations
from conftest import BASE_URL


def test_data_written_through_one_engine_is_there_through_a_new_one(client, make, fresh_db):
    org = make.org("Harbor Point Logistics", industry="Logistics")
    contact = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=contact["id"])
    make.move(deal["id"], "proposal")
    make.activity(deal_id=deal["id"], follow_up_date="2026-12-08")

    db.dispose_all()  # as after a restart
    with TestClient(app, base_url=BASE_URL) as fresh:
        assert fresh.get(f"/api/organizations/{org['id']}").json()["industry"] == "Logistics"
        moved = fresh.get(f"/api/deals/{deal['id']}").json()
        assert (moved["stage"], moved["contact_id"], moved["activity_count"]) == ("proposal", contact["id"], 1)
        assert len(fresh.get(f"/api/deals/{deal['id']}/timeline").json()) == 2


def test_a_missing_database_file_is_created_and_seeded_on_startup(tmp_path, monkeypatch):
    path = tmp_path / "nested" / "new.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    assert not path.exists()
    with TestClient(app, base_url=BASE_URL) as fresh:
        assert path.exists()
        assert len(fresh.get("/api/organizations").json()) == 60
        assert len(fresh.get("/api/deals").json()) == 200


def test_an_existing_file_is_left_as_it_is(client, make, fresh_db):
    make.org("Only this one")
    db.dispose_all()
    with TestClient(app, base_url=BASE_URL) as fresh:
        assert [o["name"] for o in fresh.get("/api/organizations").json()] == ["Only this one"]
    with db.engine_for(fresh_db).connect() as conn:
        assert list(conn.scalars(select(organizations.c.name))) == ["Only this one"]


def test_a_relative_database_path_is_taken_from_the_repo_root(monkeypatch):
    from accountable import config

    monkeypatch.setenv("ACCOUNTABLE_DB", "tmp/somewhere.db")
    assert config.db_path() == config.REPO_ROOT / "tmp" / "somewhere.db"
    monkeypatch.delenv("ACCOUNTABLE_DB")
    assert config.db_path() == config.REPO_ROOT / "data" / "accountable.db"
