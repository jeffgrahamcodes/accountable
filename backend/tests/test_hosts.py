"""The backend answers only requests addressed to this computer, so a web page
can't reach it by pointing its own domain at 127.0.0.1 (DNS rebinding)."""

import pytest
from fastapi.testclient import TestClient

from accountable.main import app


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost:5173", "[::1]:8000"])
def test_this_computers_host_names_are_answered(fresh_db, host):
    with TestClient(app) as client:
        assert client.get("/api/meta", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("host", ["attacker.example:8000", "attacker.example", "192.168.1.20:8000"])
def test_any_other_host_is_refused(fresh_db, host):
    with TestClient(app) as client:
        assert client.get("/api/organizations", headers={"host": host}).status_code == 400
        assert client.post("/api/organizations", json={"name": "Rebound"}, headers={"host": host}).status_code == 400
