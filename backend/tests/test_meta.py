"""GET /api/meta: today and the stages. Today is in the team's time zone (decision
10), and the backend won't start without its settings."""

import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from accountable.main import app, lifespan


def test_meta_gives_today_and_the_six_stages(client):
    reply = client.get("/api/meta")
    assert reply.status_code == 200
    body = reply.json()
    assert body["today"] == "2026-12-03"
    assert [(s["key"], s["label"], s["probability"]) for s in body["stages"]] == [
        ("new", "New", 10),
        ("qualified", "Qualified", 25),
        ("proposal", "Proposal", 50),
        ("negotiation", "Negotiation", 75),
        ("won", "Won", 100),
        ("lost", "Lost", 0),
    ]
    assert [s["open"] for s in body["stages"]] == [True, True, True, True, False, False]


# Decision 10: today is the date in the team's time zone. Kiritimati is UTC+14 and
# Pago Pago UTC-11, so at any moment their dates differ by a day.
EAST, WEST = "Pacific/Kiritimati", "Pacific/Pago_Pago"


def today_in(client, monkeypatch, zone: str | None) -> tuple[str, set[str]]:
    """The API's today, and the dates the zone had just before and just after asking."""
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    if zone:
        monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", zone)
    tz = ZoneInfo(zone) if zone else None
    before = datetime.now(tz).astimezone(tz).date().isoformat()
    today = client.get("/api/meta").json()["today"]
    after = datetime.now(tz).astimezone(tz).date().isoformat()
    return today, {before, after}


def test_today_is_the_date_in_the_teams_time_zone(client, monkeypatch):
    east, east_dates = today_in(client, monkeypatch, EAST)
    west, west_dates = today_in(client, monkeypatch, WEST)
    assert east in east_dates and west in west_dates
    assert east != west


def test_without_a_time_zone_today_is_the_computers_own(client, monkeypatch):
    today, dates = today_in(client, monkeypatch, None)
    assert today in dates


def test_a_frozen_moment_is_read_in_the_teams_time_zone(client, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "America/New_York")
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-12-03T23:30:00")
    meta = client.get("/api/meta").json()
    assert (meta["today"], meta["now"]) == ("2026-12-03", "2026-12-04T04:30:00Z")


def test_a_deal_won_at_8_pm_in_new_york_closes_that_day_on_a_server_in_utc(client, make, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "America/New_York")
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-12-04T01:00:00+00:00")
    deal = make.deal(make.org()["id"])
    assert make.move(deal["id"], "won")["close_date"] == "2026-12-03"


def test_an_unknown_time_zone_stops_the_backend_at_start(monkeypatch, capsys):
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Eastern")

    async def start():
        async with lifespan(app):
            pass

    with pytest.raises(SystemExit):
        asyncio.run(start())
    assert (
        "ACCOUNTABLE_TIMEZONE is 'Eastern', which isn't a time zone such as America/New_York."
        in capsys.readouterr().err
    )


def test_the_backend_stops_at_start_without_supabase_url(monkeypatch, capsys):
    monkeypatch.delenv("SUPABASE_URL")

    async def start():
        async with lifespan(app):
            pass

    with pytest.raises(SystemExit):
        asyncio.run(start())
    assert "SUPABASE_URL isn't set." in capsys.readouterr().err
