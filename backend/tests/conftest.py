"""A fresh database file per test, today fixed at Thursday, December 3, 2026,
3:00 PM, a TestClient signed in as Priya Shah, and small record builders.

The tables are built once per session by the migrations, in a template file
that each test copies, because running Alembic for every test would be slow.
No test reaches Supabase: DATABASE_URL is removed, SUPABASE_URL is an address
that's never fetched, and the backend checks tokens against the tests' own key.
Outside CI, a test that takes more than a second fails."""

import os
import shutil
import time
from datetime import date

import pytest
import tokens
from accountable import auth, db, migrate
from fastapi.testclient import TestClient

TODAY = date(2026, 12, 3)
NOW_LOCAL = "2026-12-03T15:00:00"
# The backend refuses hosts other than this computer's, so the TestClient
# can't use its default "testserver".
BASE_URL = "http://127.0.0.1"
TIME_LIMIT_SECONDS = 1.0


@pytest.hookimpl(wrapper=True)
def pytest_runtest_call(item):
    started = time.perf_counter()
    result = yield
    took = time.perf_counter() - started
    if took > TIME_LIMIT_SECONDS and not os.environ.get("CI"):
        pytest.fail(f"{item.name} took {took:.2f}s. Every unit test must run in under a second.")
    return result


@pytest.fixture(scope="session")
def template_db(tmp_path_factory):
    path = tmp_path_factory.mktemp("template") / "template.db"
    with db.engine_for(path).begin() as conn:
        migrate.upgrade(conn)
    db.dispose_all()
    return path


@pytest.fixture(autouse=True)
def fresh_db(template_db, tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    shutil.copyfile(template_db, path)
    for name in ("DATABASE_URL", "ACCOUNTABLE_TIMEZONE", "RENDER_EXTERNAL_HOSTNAME"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("SUPABASE_URL", tokens.SUPABASE_URL)
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", NOW_LOCAL)
    monkeypatch.setattr(auth, "keys", tokens.TEST_KEYS)
    yield path
    db.dispose_all()


@pytest.fixture
def client(fresh_db):
    from accountable.main import app

    with TestClient(app, base_url=BASE_URL, headers=tokens.headers(tokens.PRIYA)) as c:
        yield c


class Builders:
    """Small record builders that go through the API, so every test uses the real rules."""

    def __init__(self, client: TestClient):
        self.client = client

    def _post(self, path: str, body: dict) -> dict:
        reply = self.client.post(path, json=body)
        assert reply.status_code in (200, 201), reply.text
        return reply.json()

    def org(self, name: str = "Harbor Point Logistics", **fields) -> dict:
        return self._post("/api/organizations", {"name": name, **fields})

    def contact(self, name: str = "Dana Ruiz", organization_id: int | None = None, **fields) -> dict:
        return self._post("/api/contacts", {"name": name, "organization_id": organization_id, **fields})

    def deal(
        self,
        organization_id: int,
        name: str = "Harbor Point: annual subscription",
        *,
        value: int = 48_500,
        stage: str = "new",
        close_date: str | None = "2026-12-18",
        **fields,
    ) -> dict:
        body = {"name": name, "organization_id": organization_id, "value": value, "stage": stage, **fields}
        if close_date is not None:
            body["close_date"] = close_date
        return self._post("/api/deals", body)

    def activity(self, *, contact_id=None, deal_id=None, **fields) -> dict:
        body = {
            "type": "call",
            "description": "Discovery call",
            "occurred_at": "2026-12-02T10:00:00Z",
            "contact_id": contact_id,
            "deal_id": deal_id,
            **fields,
        }
        return self._post("/api/activities", body)

    def move(self, deal_id: int, stage: str, before_id: int | None = None) -> dict:
        reply = self.client.post(f"/api/deals/{deal_id}/move", json={"stage": stage, "before_id": before_id})
        assert reply.status_code == 200, reply.text
        return reply.json()


@pytest.fixture
def make(client) -> Builders:
    return Builders(client)


@pytest.fixture
def engine(fresh_db):
    return db.engine_for(fresh_db)
