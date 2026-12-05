"""The backend answers only requests addressed to this computer, or on Render to
the service's own onrender.com name, so a web page can't reach it by pointing its
own domain at 127.0.0.1 (DNS rebinding)."""

import pytest
import tokens
from accountable.main import app, create_app
from fastapi.testclient import TestClient


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost:5173", "[::1]:8000"])
def test_this_computers_host_names_are_answered(fresh_db, host):
    with TestClient(app, headers=tokens.headers()) as client:
        assert client.get("/api/meta", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("host", ["attacker.example:8000", "attacker.example", "192.168.1.20:8000"])
def test_any_other_host_is_refused(fresh_db, host):
    with TestClient(app, headers=tokens.headers()) as client:
        assert client.get("/api/organizations", headers={"host": host}).status_code == 400
        assert client.post("/api/organizations", json={"name": "Rebound"}, headers={"host": host}).status_code == 400


def test_renders_host_name_is_answered_when_render_sets_it(fresh_db, monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    with TestClient(create_app(), headers=tokens.headers()) as client:
        assert client.get("/api/meta", headers={"host": "accountable.onrender.com"}).status_code == 200
        assert client.get("/api/meta", headers={"host": "127.0.0.1:8000"}).status_code == 200
        assert client.get("/api/meta", headers={"host": "someone-else.onrender.com"}).status_code == 400


def test_renders_host_name_is_refused_elsewhere(fresh_db):
    with TestClient(create_app(), headers=tokens.headers()) as client:
        assert client.get("/api/meta", headers={"host": "accountable.onrender.com"}).status_code == 400
