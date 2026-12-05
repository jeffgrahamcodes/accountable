"""Every route under /api needs a valid Supabase access token (auth.md, Backend
rules), from someone an admin has given access (decision 13). Without one the
reply is 401 and nothing is read or changed. The person comes from the token,
never from the request, and their people row is kept up to date from it. Keys
are fetched once, and again only for an unknown key."""

import re
import time

import jwt
import pytest
import tokens
from accountable import auth
from accountable.main import app
from accountable.schema import metadata, people
from accountable.seed import seed
from conftest import BASE_URL
from fastapi.testclient import TestClient
from sqlalchemy import select

# A body each change would accept, so a refusal is the only thing stopping it.
BODIES = {
    ("POST", "/api/organizations"): {"name": "Refused Inc"},
    ("PATCH", "/api/organizations/{organization_id}"): {"name": "Renamed Inc"},
    ("POST", "/api/contacts"): {"name": "Refused Person"},
    ("PATCH", "/api/contacts/{contact_id}"): {"name": "Renamed Person"},
    ("POST", "/api/deals"): {"name": "Refused deal", "organization_id": 1, "value": 100, "close_date": "2026-12-20"},
    ("PATCH", "/api/deals/{deal_id}"): {"stage": "won"},
    ("POST", "/api/deals/{deal_id}/move"): {"stage": "lost"},
    ("POST", "/api/activities"): {
        "type": "note",
        "description": "Refused",
        "occurred_at": "2026-12-01T10:00:00Z",
        "deal_id": 1,
    },
    ("PATCH", "/api/activities/{activity_id}"): {"done": True},
}


def api_routes() -> list[tuple[str, str]]:
    """Every route under /api, from the app's own schema, so a new one can't be missed."""
    return sorted(
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path.startswith("/api/")
        for method in operations
    )


def snapshot(engine) -> dict:
    with engine.connect() as conn:
        return {name: conn.execute(select(table)).all() for name, table in metadata.tables.items()}


@pytest.fixture
def anonymous(fresh_db):
    with TestClient(app, base_url=BASE_URL) as c:
        yield c


def now() -> int:
    return int(time.time())


BAD_AUTHORIZATIONS = {
    "missing": None,
    "not bearer": "Basic cHJpeWE6cGFzc3dvcmQ=",
    "empty": "Bearer ",
    "malformed": "Bearer not-a-token",
    "another key": f"Bearer {tokens.token(key=tokens.OTHER_KEY)}",
    "another key, unknown kid": f"Bearer {tokens.token(key=tokens.OTHER_KEY, kid='someone-elses')}",
    "expired": f"Bearer {tokens.token(iat=now() - 7200, exp=now() - 3600)}",
    "another issuer": f"Bearer {tokens.token(iss='https://elsewhere.supabase.test/auth/v1')}",
    "another audience": f"Bearer {tokens.token(aud='anon')}",
    "no sub": f"Bearer {tokens.token(sub=None)}",
    "no email": f"Bearer {tokens.token(email=None)}",
    "empty email": f"Bearer {tokens.token(email='')}",
    "HS256": f"Bearer {jwt.encode({'sub': 'x', 'email': 'x@x.example'}, 'a-shared-secret-of-thirty-two-bytes', 'HS256')}",
}


# Good tokens, from people who can sign in to the Supabase project but haven't
# been given access.
WITHOUT_ACCESS = {
    "signed themselves up": tokens.token(tokens.OUTSIDER),
    "no app metadata": tokens.token(app_metadata=None),
    "access taken away": tokens.token(app_metadata={**tokens.SIGNED_UP, "accountable_access": False}),
    "access as text": tokens.token(app_metadata={**tokens.SIGNED_UP, "accountable_access": "true"}),
    # A person can change their own user_metadata, so it can't give access.
    "access in user metadata": tokens.token(
        tokens.OUTSIDER, user_metadata={"display_name": "Sam Ortiz", "accountable_access": True}
    ),
}


def assert_every_route_refuses(client: TestClient, headers: dict[str, str], message: str):
    for method, path in api_routes():
        url = re.sub(r"\{[^}]+\}", "1", path)
        reply = client.request(method, url, json=BODIES.get((method, path)), headers=headers)
        assert (reply.status_code, reply.json()) == (401, {"message": message}), (method, url)


def test_the_route_list_covers_the_whole_api():
    routes = api_routes()
    assert ("GET", "/api/me") in routes and ("GET", "/api/meta") in routes
    assert len(routes) >= 25
    assert {key for key in BODIES} <= set(routes)


@pytest.mark.parametrize("kind", BAD_AUTHORIZATIONS)
def test_every_route_refuses_a_bad_token_and_changes_nothing(anonymous, engine, monkeypatch, kind):
    # Far from the real date: the token's expiry is checked by the real clock.
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2000-01-01T09:00:00")
    seed("sample", engine)
    before = snapshot(engine)
    authorization = BAD_AUTHORIZATIONS[kind]
    headers = {"Authorization": authorization} if authorization else {}
    assert_every_route_refuses(anonymous, headers, "Sign in to continue.")
    assert snapshot(engine) == before


@pytest.mark.parametrize("kind", WITHOUT_ACCESS)
def test_every_route_refuses_a_good_token_without_access_and_adds_no_one(anonymous, engine, kind):
    seed("sample", engine)
    before = snapshot(engine)
    headers = {"Authorization": f"Bearer {WITHOUT_ACCESS[kind]}"}
    no_access = "This account hasn't been given access to Accountable. Ask whoever runs it to add you."
    assert_every_route_refuses(anonymous, headers, no_access)
    assert snapshot(engine) == before
    assert people_rows(engine) == []


def test_a_good_token_is_accepted_whatever_the_apps_frozen_clock_says(anonymous, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2099-06-01T09:00:00")
    assert anonymous.get("/api/meta", headers=tokens.headers()).status_code == 200


def test_an_expired_token_is_accepted_within_30_seconds_leeway(anonymous):
    assert anonymous.get("/api/meta", headers=tokens.headers(exp=now() - 20)).status_code == 200
    assert anonymous.get("/api/meta", headers=tokens.headers(exp=now() - 40)).status_code == 401


def test_the_person_comes_from_the_token_even_when_the_body_names_someone_else(client):
    tom = tokens.TOM.id
    org = client.post("/api/organizations", json={"name": "Harbor Point", "created_by": tom, "updated_by": tom})
    assert (org.json()["added_by"], org.json()["changed_by"]) == ("Priya Shah", None)
    changed = client.patch(f"/api/organizations/{org.json()['id']}", json={"notes": "Hi", "updated_by": tom})
    assert changed.json()["changed_by"] == "Priya Shah"


def test_me_is_the_signed_in_person(anonymous):
    me = anonymous.get("/api/me", headers=tokens.headers(tokens.PRIYA)).json()
    assert me == {"id": tokens.PRIYA.id, "email": "priya@accountable.example", "name": "Priya Shah"}
    jo = anonymous.get("/api/me", headers=tokens.headers(tokens.JO)).json()
    assert jo == {"id": tokens.JO.id, "email": "jo@accountable.example", "name": "jo@accountable.example"}


def people_rows(engine) -> list:
    with engine.connect() as conn:
        return conn.execute(select(people.c.id, people.c.email, people.c.display_name, people.c.updated_at)).all()


def test_a_people_row_is_added_on_the_first_request(anonymous, engine):
    assert people_rows(engine) == []
    anonymous.get("/api/meta", headers=tokens.headers(tokens.TOM))
    anonymous.get("/api/meta", headers=tokens.headers(tokens.JO))
    assert [row[:3] for row in people_rows(engine)] == [
        (tokens.TOM.id, "tom@accountable.example", "Tom Becker"),
        (tokens.JO.id, "jo@accountable.example", None),
    ]


def test_a_people_row_is_updated_when_the_name_or_email_changes(anonymous, engine):
    anonymous.get("/api/meta", headers=tokens.headers(tokens.TOM))
    renamed = tokens.headers(tokens.TOM, user_metadata={"display_name": "Thomas Becker"})
    anonymous.get("/api/meta", headers=renamed)
    assert people_rows(engine)[0][1:3] == ("tom@accountable.example", "Thomas Becker")
    anonymous.get("/api/meta", headers=tokens.headers(tokens.TOM, email="thomas@accountable.example"))
    assert people_rows(engine)[0][1:3] == ("thomas@accountable.example", "Tom Becker")


def test_a_people_row_is_not_rewritten_when_nothing_has_changed(anonymous, engine):
    anonymous.get("/api/meta", headers=tokens.headers(tokens.TOM))
    first = people_rows(engine)
    anonymous.get("/api/organizations", headers=tokens.headers(tokens.TOM))
    anonymous.post("/api/organizations", json={"name": "Fernwood"}, headers=tokens.headers(tokens.TOM))
    assert people_rows(engine) == first


class Published:
    """A stand-in for Supabase's JWKS address that counts its fetches."""

    def __init__(self, *keys: dict):
        self.keys = list(keys)
        self.fetches = 0
        self.fails = False

    def __call__(self) -> dict:
        self.fetches += 1
        if self.fails:
            raise OSError("Supabase can't be reached")
        return {"keys": self.keys}


@pytest.fixture
def clock_at(monkeypatch):
    moment = [1000.0]
    monkeypatch.setattr(auth.time, "monotonic", lambda: moment[0])

    def move_to(seconds: float):
        moment[0] = 1000.0 + seconds

    return move_to


def test_keys_are_fetched_once_and_kept(clock_at):
    published = Published(tokens.published())
    keys = auth.PublishedKeys(fetch=published)
    for seconds in (0, 10, 3600):
        clock_at(seconds)
        assert keys.get(tokens.KID) is not None
    assert published.fetches == 1


def test_an_unknown_kid_fetches_again_at_most_once_a_minute(clock_at):
    published = Published(tokens.published())
    keys = auth.PublishedKeys(fetch=published)
    keys.get(tokens.KID)
    published.keys.append(tokens.published(tokens.OTHER_KEY, "rotated"))
    clock_at(30)
    assert keys.get("rotated") is None
    assert keys.get("made-up") is None
    assert published.fetches == 1
    clock_at(60)
    assert keys.get("rotated") is not None
    assert published.fetches == 2
    clock_at(90)
    assert keys.get("made-up") is None
    assert published.fetches == 2


def test_a_failed_fetch_keeps_the_keys_already_held(clock_at):
    published = Published(tokens.published())
    keys = auth.PublishedKeys(fetch=published)
    keys.get(tokens.KID)
    published.fails = True
    clock_at(61)
    assert keys.get("unknown") is None
    assert keys.get(tokens.KID) is not None
    assert published.fetches == 2


def test_a_token_signed_with_a_newly_published_key_is_accepted(anonymous, monkeypatch, clock_at):
    published = Published(tokens.published())
    monkeypatch.setattr(auth, "keys", auth.PublishedKeys(fetch=published))
    assert anonymous.get("/api/meta", headers=tokens.headers()).status_code == 200
    published.keys.append(tokens.published(tokens.OTHER_KEY, "rotated"))
    clock_at(61)
    rotated = tokens.headers(key=tokens.OTHER_KEY, kid="rotated")
    assert anonymous.get("/api/meta", headers=rotated).status_code == 200


def test_a_failed_fetch_is_tried_again_after_5_seconds_not_a_minute(clock_at):
    published = Published(tokens.published())
    published.fails = True
    keys = auth.PublishedKeys(fetch=published)
    assert keys.get(tokens.KID) is None
    published.fails = False
    clock_at(4)
    assert keys.get(tokens.KID) is None
    assert published.fetches == 1
    clock_at(5)
    assert keys.get(tokens.KID) is not None
    assert published.fetches == 2


def test_a_token_gets_a_503_not_a_401_while_the_keys_cannot_be_fetched(anonymous, monkeypatch, clock_at):
    # A 401 would end a session that may be good. Without a token it's still a 401.
    published = Published(tokens.published())
    published.fails = True
    monkeypatch.setattr(auth, "keys", auth.PublishedKeys(fetch=published))
    reply = anonymous.get("/api/meta", headers=tokens.headers())
    assert (reply.status_code, reply.json()) == (503, {"message": auth.KEYS_UNREACHABLE})
    assert anonymous.get("/api/meta").status_code == 401

    published.fails = False
    clock_at(5)
    assert anonymous.get("/api/meta", headers=tokens.headers()).status_code == 200
