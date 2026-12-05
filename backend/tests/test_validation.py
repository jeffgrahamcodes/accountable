"""422 for invalid input with a message for each field, 409 for a duplicate name, 404 for unknown ids."""

import pytest


def fields(reply) -> dict:
    assert reply.status_code == 422, reply.text
    body = reply.json()
    assert isinstance(body["message"], str) and body["message"]
    return body["fields"]


@pytest.mark.parametrize(
    ("path", "body", "field", "message"),
    [
        ("/api/organizations", {}, "name", "Enter a name"),
        ("/api/organizations", {"name": "   "}, "name", "Enter a name"),
        ("/api/contacts", {"email": "a@b.example"}, "name", "Enter a name"),
        ("/api/deals", {"organization_id": 1, "value": 5000, "close_date": "2026-12-18"}, "name", "Enter a name"),
        (
            "/api/deals",
            {"name": "X", "value": 5000, "close_date": "2026-12-18"},
            "organization_id",
            "Pick an organization",
        ),
        ("/api/deals", {"name": "X", "organization_id": 1, "close_date": "2026-12-18"}, "value", None),
        ("/api/activities", {"deal_id": 1, "description": "x", "occurred_at": "2026-12-01T10:00:00Z"}, "type", None),
        (
            "/api/activities",
            {"deal_id": 1, "type": "call", "occurred_at": "2026-12-01T10:00:00Z"},
            "description",
            "Enter a description",
        ),
        ("/api/activities", {"deal_id": 1, "type": "call", "description": "x"}, "occurred_at", "Enter a date and time"),
    ],
)
def test_each_required_field_missing_gives_its_message(client, path, body, field, message):
    got = fields(client.post(path, json=body))
    assert field in got
    if message:
        assert got[field] == message


def test_an_open_deal_needs_a_close_date(client, make):
    org = make.org()
    got = fields(client.post("/api/deals", json={"name": "X", "organization_id": org["id"], "value": 5000}))
    assert got == {"close_date": "Enter a close date"}


@pytest.mark.parametrize("value", [-1, 10_000_001, "48,500", 12.5])
def test_value_outside_the_range_is_refused(client, make, value):
    org = make.org()
    body = {"name": "X", "organization_id": org["id"], "value": value, "close_date": "2026-12-18"}
    assert "value" in fields(client.post("/api/deals", json=body))


@pytest.mark.parametrize("value", [0, 10_000_000])
def test_value_at_the_ends_of_the_range_is_accepted(client, make, value):
    org = make.org()
    assert make.deal(org["id"], value=value)["value"] == value


@pytest.mark.parametrize("probability", [-1, 101])
def test_probability_outside_0_to_100_is_refused(client, make, probability):
    org = make.org()
    body = {
        "name": "X",
        "organization_id": org["id"],
        "value": 5000,
        "close_date": "2026-12-18",
        "probability": probability,
    }
    assert fields(client.post("/api/deals", json=body))["probability"] == "Enter a probability from 0 to 100"


@pytest.mark.parametrize("email", ["dana", "dana@", "dana@harbor", "da na@harbor.example"])
def test_a_bad_email_is_refused(client, email):
    assert fields(client.post("/api/contacts", json={"name": "Dana", "email": email})) == {
        "email": "Enter a valid email address"
    }


def test_a_bad_stage_or_status_is_refused(client, make):
    org = make.org()
    body = {"name": "X", "organization_id": org["id"], "value": 5000, "close_date": "2026-12-18", "stage": "maybe"}
    assert fields(client.post("/api/deals", json=body)) == {"stage": "Pick a stage"}
    assert "status" in fields(client.post("/api/contacts", json={"name": "Dana", "status": "friend"}))


@pytest.mark.parametrize(
    ("given", "saved"),
    [
        ("harborpoint.example", "https://harborpoint.example"),
        ("www.harborpoint.example/about", "https://www.harborpoint.example/about"),
        ("http://harborpoint.example", "http://harborpoint.example"),
        ("HTTPS://harborpoint.example", "HTTPS://harborpoint.example"),
        ("localhost:3000", "https://localhost:3000"),
    ],
)
def test_a_website_without_a_scheme_gets_https(client, given, saved):
    assert client.post("/api/organizations", json={"name": "Harbor", "website": given}).json()["website"] == saved


@pytest.mark.parametrize(
    "website", ["javascript:alert(1)", "ftp://files.example", "data:text/html,hi", "mailto:a@b.example"]
)
def test_websites_other_than_http_and_https_are_refused(client, website):
    assert "website" in fields(client.post("/api/organizations", json={"name": "Harbor", "website": website}))


def test_a_duplicate_organization_name_in_any_case_gives_409(client, make):
    make.org("Harbor Point Logistics")
    reply = client.post("/api/organizations", json={"name": "harbor POINT logistics"})
    assert reply.status_code == 409
    assert reply.json() == {"message": "An organization called Harbor Point Logistics already exists."}

    other = make.org("Fernwood Dental")
    reply = client.patch(f"/api/organizations/{other['id']}", json={"name": "HARBOR point Logistics"})
    assert reply.status_code == 409
    # Renaming an organization to its own name in another case is fine.
    assert client.patch(f"/api/organizations/{other['id']}", json={"name": "FERNWOOD Dental"}).status_code == 200


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/api/organizations/999"),
        ("patch", "/api/organizations/999"),
        ("delete", "/api/organizations/999"),
        ("get", "/api/contacts/999"),
        ("delete", "/api/contacts/999"),
        ("get", "/api/deals/999"),
        ("delete", "/api/deals/999"),
        ("get", "/api/deals/999/timeline"),
        ("get", "/api/contacts/999/timeline"),
        ("get", "/api/organizations/999/timeline"),
        ("delete", "/api/activities/999"),
        ("patch", "/api/activities/999"),
    ],
)
def test_an_unknown_id_gives_404(client, method, path):
    kwargs = {"json": {}} if method == "patch" else {}
    reply = getattr(client, method)(path, **kwargs)
    assert reply.status_code == 404
    assert "message" in reply.json() and "fields" not in reply.json()


def test_an_activity_on_both_a_contact_and_a_deal_or_on_neither_gives_422(client, make):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(org["id"])
    base = {"type": "call", "description": "x", "occurred_at": "2026-12-01T10:00:00Z"}
    both = client.post("/api/activities", json={**base, "contact_id": contact["id"], "deal_id": deal["id"]})
    neither = client.post("/api/activities", json=base)
    assert both.status_code == 422
    assert neither.status_code == 422
    assert both.json()["message"] == neither.json()["message"] == "Log an activity on a contact or a deal, not both."


def test_a_contact_or_deal_pointing_at_a_missing_record_is_refused(client, make):
    assert "organization_id" in fields(client.post("/api/contacts", json={"name": "Dana", "organization_id": 999}))
    body = {"name": "X", "organization_id": 999, "value": 5000, "close_date": "2026-12-18"}
    assert fields(client.post("/api/deals", json=body)) == {"organization_id": "Pick an organization"}


def _record(make, kind: str) -> dict:
    org = make.org()
    if kind == "organizations":
        return org
    if kind == "contacts":
        return make.contact(organization_id=org["id"])
    deal = make.deal(org["id"])
    return deal if kind == "deals" else make.activity(deal_id=deal["id"])


@pytest.mark.parametrize(
    ("kind", "field", "message"),
    [
        ("organizations", "name", "Enter a name"),
        ("contacts", "name", "Enter a name"),
        ("contacts", "status", "Pick a status: lead, qualified or customer"),
        ("deals", "name", "Enter a name"),
        ("deals", "organization_id", "Pick an organization"),
        ("deals", "stage", "Pick a stage"),
        ("deals", "value", "Enter a value in US dollars, from $0 to $10,000,000"),
        ("deals", "close_date", "Enter a close date"),
        ("activities", "type", "Pick a type: note, call or email"),
        ("activities", "description", "Enter a description"),
        ("activities", "occurred_at", "Enter a date and time"),
        ("activities", "done", "Choose done or not done"),
    ],
)
def test_a_field_every_record_needs_cannot_be_cleared_with_null(client, make, kind, field, message):
    record = _record(make, kind)
    assert fields(client.patch(f"/api/{kind}/{record['id']}", json={field: None})) == {field: message}
